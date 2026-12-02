import { createHash, randomBytes } from "node:crypto";
import type { AdminScope } from "./asset-types";
import type { ExternalRequestDeliveryDestination, ExternalRequestProduct, ExternalRequestSettings } from "./external-request-types";

export type ExternalRequestSettingsRecord = ExternalRequestSettings & { organizationId: string };
export type ExternalRequestSettingsRepository = {
  find(organizationId: string): Promise<ExternalRequestSettingsRecord | undefined>;
  upsert(settings: ExternalRequestSettingsRecord): Promise<ExternalRequestSettingsRecord>;
};

export function hashExternalRequestToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createExternalRequestToken(): string {
  return randomBytes(32).toString("base64url");
}

const products = new Set<ExternalRequestProduct>(["signature", "profile"]);
const destinations = new Set<ExternalRequestDeliveryDestination>(["requester", "collaborators", "both"]);

export function defaultExternalRequestSettings(organizationId: string): ExternalRequestSettings & { organizationId: string } {
  return {
    organizationId,
    enabled: true,
    verificationRequired: true,
    authorizedDomainsOnly: true,
    trackingEnabled: true,
    adminEmailNotifications: true,
    requesterEmailNotifications: true,
    collaboratorEmailNotifications: true,
    authorizedDomains: [],
    availableProducts: ["signature", "profile"],
    defaultDeliveryDestination: "requester",
  };
}

export function validateExternalRequestSettings(input: unknown): ExternalRequestSettings {
  if (!input || typeof input !== "object") throw new Error("La configuración no es válida.");
  const value = input as Partial<ExternalRequestSettings>;
  const availableProducts = value.availableProducts;
  const authorizedDomains = value.authorizedDomains;
  if (!Array.isArray(availableProducts) || availableProducts.length < 1 || availableProducts.some(product => !products.has(product))) {
    throw new Error("Producto no disponible.");
  }
  if (!Array.isArray(authorizedDomains) || authorizedDomains.some(domain => typeof domain !== "string" || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain.trim()))) {
    throw new Error("El dominio autorizado no es válido.");
  }
  if (!destinations.has(value.defaultDeliveryDestination as ExternalRequestDeliveryDestination)) {
    throw new Error("El destino de entrega no es válido.");
  }
  const flags = [
    "enabled",
    "verificationRequired",
    "authorizedDomainsOnly",
    "trackingEnabled",
    "adminEmailNotifications",
    "requesterEmailNotifications",
    "collaboratorEmailNotifications",
  ] as const;
  if (flags.some(flag => typeof value[flag] !== "boolean")) throw new Error("La configuración no es válida.");
  return {
    enabled: value.enabled!,
    verificationRequired: value.verificationRequired!,
    authorizedDomainsOnly: value.authorizedDomainsOnly!,
    trackingEnabled: value.trackingEnabled!,
    adminEmailNotifications: value.adminEmailNotifications!,
    requesterEmailNotifications: value.requesterEmailNotifications!,
    collaboratorEmailNotifications: value.collaboratorEmailNotifications!,
    authorizedDomains: [...new Set(authorizedDomains.map(domain => domain.trim().toLowerCase()))],
    availableProducts: [...new Set(availableProducts)] as ExternalRequestProduct[],
    defaultDeliveryDestination: value.defaultDeliveryDestination as ExternalRequestDeliveryDestination,
  };
}

export function createExternalRequestSettingsService(repository: ExternalRequestSettingsRepository) {
  return {
    async getSettings(organizationId: string): Promise<ExternalRequestSettingsRecord> {
      return (await repository.find(organizationId)) ?? defaultExternalRequestSettings(organizationId);
    },
    async updateSettings(organizationId: string, input: unknown): Promise<ExternalRequestSettingsRecord> {
      return repository.upsert({
        organizationId,
        ...validateExternalRequestSettings(input),
      });
    },
  };
}

async function defaultRepository(): Promise<ExternalRequestSettingsRepository> {
  const { db } = await import("@/db/client");
  const { eq } = await import("drizzle-orm");
  const { signatureExternalRequestSettings } = await import("./db");
  return {
    async find(organizationId) {
      const [row] = await db.select({
        organizationId: signatureExternalRequestSettings.organizationId,
        enabled: signatureExternalRequestSettings.enabled,
        verificationRequired: signatureExternalRequestSettings.verificationRequired,
        authorizedDomainsOnly: signatureExternalRequestSettings.authorizedDomainsOnly,
        trackingEnabled: signatureExternalRequestSettings.trackingEnabled,
        adminEmailNotifications: signatureExternalRequestSettings.adminEmailNotifications,
        requesterEmailNotifications: signatureExternalRequestSettings.requesterEmailNotifications,
        collaboratorEmailNotifications: signatureExternalRequestSettings.collaboratorEmailNotifications,
        authorizedDomains: signatureExternalRequestSettings.authorizedDomains,
        availableProducts: signatureExternalRequestSettings.availableProducts,
        defaultDeliveryDestination: signatureExternalRequestSettings.defaultDeliveryDestination,
      }).from(signatureExternalRequestSettings).where(eq(signatureExternalRequestSettings.organizationId, organizationId)).limit(1);
      return row as ExternalRequestSettingsRecord | undefined;
    },
    async upsert(settings) {
      const [row] = await db.insert(signatureExternalRequestSettings).values(settings).onConflictDoUpdate({
        target: signatureExternalRequestSettings.organizationId,
        set: {
          enabled: settings.enabled,
          verificationRequired: settings.verificationRequired,
          authorizedDomainsOnly: settings.authorizedDomainsOnly,
          trackingEnabled: settings.trackingEnabled,
          adminEmailNotifications: settings.adminEmailNotifications,
          requesterEmailNotifications: settings.requesterEmailNotifications,
          collaboratorEmailNotifications: settings.collaboratorEmailNotifications,
          authorizedDomains: settings.authorizedDomains,
          availableProducts: settings.availableProducts,
          defaultDeliveryDestination: settings.defaultDeliveryDestination,
          updatedAt: new Date(),
        },
      }).returning();
      if (!row) throw new Error("No se pudo guardar la configuración de solicitudes.");
      return row as ExternalRequestSettingsRecord;
    },
  };
}

export async function getExternalRequestSettings(scope: Pick<AdminScope, "organizationId">): Promise<ExternalRequestSettingsRecord> {
  return createExternalRequestSettingsService(await defaultRepository()).getSettings(scope.organizationId);
}

export async function updateExternalRequestSettings(scope: Pick<AdminScope, "organizationId">, input: unknown): Promise<ExternalRequestSettingsRecord> {
  return createExternalRequestSettingsService(await defaultRepository()).updateSettings(scope.organizationId, input);
}
