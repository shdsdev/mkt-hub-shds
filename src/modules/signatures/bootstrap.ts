import { signatureCompanies, signatureSettings } from "./db";

/**
 * Provision only missing defaults. Existing company names, activity, and settings
 * are administrator-owned and must never be reset by a later bootstrap.
 */
export async function bootstrapSignatureOrganization(scope: {
  userId: string;
  organizationId: string;
}): Promise<void> {
  const { db } = await import("@/db/client");
  await db.transaction(async (tx) => {
    await tx.insert(signatureCompanies).values([
      { organizationId: scope.organizationId, code: "SHADES", name: "Shades de México", active: true },
      { organizationId: scope.organizationId, code: "BMIGHTY", name: "BMighty", active: true },
      { organizationId: scope.organizationId, code: "DRAPERY", name: "Shades Drapery", active: true },
    ]).onConflictDoNothing({
      target: [signatureCompanies.organizationId, signatureCompanies.code],
    });
    await tx.insert(signatureSettings).values({
      organizationId: scope.organizationId,
      defaultDeliveryMode: "manual",
      defaultChannel: "email",
    }).onConflictDoNothing({ target: signatureSettings.organizationId });
  });
}
