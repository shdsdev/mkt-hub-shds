import { eq } from "drizzle-orm";
import { z } from "zod";
import type { AdminScope } from "./asset-types";

export type DeliveryMode = "manual" | "automatic";
export type DeliveryChannel = "email" | "whatsapp";
export type SignatureSettings = {
  organizationId: string;
  defaultDeliveryMode: DeliveryMode;
  defaultChannel: DeliveryChannel;
  maxBatchSize: number;
};
export type SignatureSettingsInput = Omit<SignatureSettings, "organizationId">;

const settingsSchema = z.object({
  defaultDeliveryMode: z.enum(["manual", "automatic"]),
  defaultChannel: z.enum(["email", "whatsapp"]),
  maxBatchSize: z.number().int().refine(value => value >= 1 && value <= 10000, "El lote máximo debe estar entre 1 y 10000."),
}).superRefine((value, context) => {
  if (value.defaultDeliveryMode === "automatic" && value.defaultChannel !== "email") {
    context.addIssue({ code: "custom", path: ["defaultChannel"], message: "La entrega automática local solo admite email." });
  }
});

export type SignatureSettingsRepository = {
  find(organizationId: string): Promise<SignatureSettings | undefined>;
  upsert(settings: SignatureSettings): Promise<SignatureSettings>;
};

const defaults = (organizationId: string): SignatureSettings => ({
  organizationId,
  defaultDeliveryMode: "manual",
  defaultChannel: "email",
  maxBatchSize: 300,
});

export function validateSignatureSettings(input: unknown): SignatureSettingsInput {
  const result = settingsSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(issue?.message ?? "La configuración no es válida.");
  }
  return result.data;
}

export function createSignatureSettingsService(repository: SignatureSettingsRepository) {
  return {
    async getSettings(scope: Pick<AdminScope, "organizationId">): Promise<SignatureSettings> {
      return (await repository.find(scope.organizationId)) ?? defaults(scope.organizationId);
    },
    async updateSettings(scope: Pick<AdminScope, "organizationId">, input: unknown): Promise<SignatureSettings> {
      const value = validateSignatureSettings(input);
      return repository.upsert({ organizationId: scope.organizationId, ...value });
    },
  };
}

async function defaultRepository(): Promise<SignatureSettingsRepository> {
  const { db } = await import("@/db/client");
  const { signatureSettings } = await import("./db");
  return {
    async find(organizationId) {
      const [row] = await db.select({
        organizationId: signatureSettings.organizationId,
        defaultDeliveryMode: signatureSettings.defaultDeliveryMode,
        defaultChannel: signatureSettings.defaultChannel,
        maxBatchSize: signatureSettings.maxBatchSize,
      }).from(signatureSettings).where(eq(signatureSettings.organizationId, organizationId)).limit(1);
      return row;
    },
    async upsert(settings) {
      const [row] = await db.insert(signatureSettings).values(settings).onConflictDoUpdate({
        target: signatureSettings.organizationId,
        set: {
          defaultDeliveryMode: settings.defaultDeliveryMode,
          defaultChannel: settings.defaultChannel,
          maxBatchSize: settings.maxBatchSize,
          updatedAt: new Date(),
        },
      }).returning({
        organizationId: signatureSettings.organizationId,
        defaultDeliveryMode: signatureSettings.defaultDeliveryMode,
        defaultChannel: signatureSettings.defaultChannel,
        maxBatchSize: signatureSettings.maxBatchSize,
      });
      if (!row) throw new Error("No se pudo guardar la configuración.");
      return row;
    },
  };
}

export async function getSignatureSettings(scope: Pick<AdminScope, "organizationId">): Promise<SignatureSettings> {
  return createSignatureSettingsService(await defaultRepository()).getSettings(scope);
}

export async function updateSignatureSettings(scope: Pick<AdminScope, "organizationId">, input: unknown): Promise<SignatureSettings> {
  return createSignatureSettingsService(await defaultRepository()).updateSettings(scope, input);
}
