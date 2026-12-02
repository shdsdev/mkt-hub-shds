import { createHash, randomUUID } from "node:crypto";
import type { ExternalRequestSettings } from "./external-request-types";

type VerificationChallenge = {
  organizationId: string;
  email: string;
  emailHash: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
};

type VerificationSession = {
  organizationId: string;
  email: string;
  tokenHash: string;
  expiresAt: Date;
};

export type ExternalVerificationRepository = {
  createChallenge(value: VerificationChallenge): Promise<void>;
  getLatestChallenge(organizationId: string, emailHash: string): Promise<(VerificationChallenge & { consumedAt?: Date | null }) | undefined>;
  consumeChallenge(organizationId: string, emailHash: string): Promise<void>;
  createSession(value: VerificationSession): Promise<void>;
};

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isAuthorizedRequesterDomain(email: string, domains: string[]): boolean {
  const normalizedEmail = normalizeEmail(email);
  const at = normalizedEmail.lastIndexOf("@");
  if (at < 1) return false;
  const domain = normalizedEmail.slice(at + 1);
  return domains.some(candidate => candidate.trim().toLowerCase() === domain);
}

export function hashVerificationCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export function createExternalVerificationService(input: {
  repository: ExternalVerificationRepository;
  sendCode: (email: string, code: string) => Promise<void>;
  now?: () => Date;
  generateCode?: () => string;
  generateToken?: () => string;
}) {
  const now = input.now ?? (() => new Date());
  const generateCode = input.generateCode ?? (() => String(Math.floor(100000 + Math.random() * 900000)));
  const generateToken = input.generateToken ?? randomUUID;
  return {
    async requestCode(organizationId: string, rawEmail: string, settings: ExternalRequestSettings) {
      const email = normalizeEmail(rawEmail);
      if (settings.authorizedDomainsOnly && !isAuthorizedRequesterDomain(email, settings.authorizedDomains)) {
        throw new Error("El correo no pertenece a un dominio autorizado.");
      }
      const code = generateCode();
      const current = now();
      await input.repository.createChallenge({
        organizationId,
        email,
        emailHash: hashVerificationCode(email),
        codeHash: hashVerificationCode(code),
        attempts: 0,
        expiresAt: new Date(current.getTime() + 10 * 60 * 1000),
      });
      await input.sendCode(email, code);
    },
    async verifyCode(organizationId: string, rawEmail: string, code: string) {
      const email = normalizeEmail(rawEmail);
      const emailHash = hashVerificationCode(email);
      const challenge = await input.repository.getLatestChallenge(organizationId, emailHash);
      const current = now();
      if (!challenge || challenge.consumedAt || challenge.expiresAt <= current || challenge.attempts >= 5) {
        throw new Error("El código no es válido o ya expiró.");
      }
      if (hashVerificationCode(code) !== challenge.codeHash) {
        throw new Error("El código no es válido o ya expiró.");
      }
      const token = generateToken();
      await input.repository.consumeChallenge(organizationId, emailHash);
      await input.repository.createSession({
        organizationId,
        email,
        tokenHash: hashVerificationCode(token),
        expiresAt: new Date(current.getTime() + 24 * 60 * 60 * 1000),
      });
      return { token, email };
    },
  };
}
