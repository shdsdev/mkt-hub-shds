import { createHash } from "node:crypto";
import { normalizeEmail } from "./external-request-verification";

export type ExternalRequestConfirmationRecord<TPayload = unknown> = {
  organizationId: string;
  email: string;
  tokenHash: string;
  payload: TPayload;
  expiresAt: Date;
  confirmedAt?: Date | null;
};

export type ExternalRequestConfirmationRepository<TPayload = unknown> = {
  create(record: ExternalRequestConfirmationRecord<TPayload>): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<ExternalRequestConfirmationRecord<TPayload> | undefined>;
  consume(tokenHash: string): Promise<void>;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createExternalRequestConfirmationService<TPayload>(input: {
  repository: ExternalRequestConfirmationRepository<TPayload>;
  sendConfirmation: (email: string, token: string) => Promise<void>;
  now?: () => Date;
  generateToken: () => string;
  ttlMs?: number;
}) {
  const now = input.now ?? (() => new Date());
  const ttlMs = input.ttlMs ?? 30 * 60 * 1000;

  return {
    async request(organizationId: string, rawEmail: string, payload: TPayload) {
      const email = normalizeEmail(rawEmail);
      const token = input.generateToken();
      await input.repository.create({
        organizationId,
        email,
        tokenHash: hashToken(token),
        payload,
        expiresAt: new Date(now().getTime() + ttlMs),
      });
      await input.sendConfirmation(email, token);
    },

    async confirm(token: string) {
      const record = await input.repository.findByTokenHash(hashToken(token));
      if (!record || record.confirmedAt || record.expiresAt <= now()) {
        throw new Error("La liga de confirmación no es válida o ya expiró.");
      }
      await input.repository.consume(record.tokenHash);
      return {
        organizationId: record.organizationId,
        email: record.email,
        payload: record.payload,
      };
    },
  };
}
