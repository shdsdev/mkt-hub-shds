import { createHash } from "node:crypto";
import type { AdminScope } from "./asset-types";
import { buildGenerationSnapshot, validateGenerationConfirmation, validateGenerationSelection, type GenerationConfirmation, type GenerationSelectionInput } from "./selection";
import type { Product } from "./types";
import type { Collaborator, Company } from "./collaborator-types";

export type { GenerationConfirmation } from "./selection";

export type GenerationRequest = Pick<GenerationSelectionInput, "companyId" | "collaboratorIds" | "products"> & GenerationConfirmation;
export type GenerationPreview = {
  snapshot: ReturnType<typeof buildGenerationSnapshot>;
  templateVersionIds: Partial<Record<Product, string>>;
  recipients: string[];
  requestKey: string;
};

export type GenerationData = {
  collaborators: Collaborator[];
  companies: Company[];
  publishedProducts: Record<string, Product[]>;
};

export async function getGenerationData(scope: AdminScope): Promise<GenerationData> {
  const { getCollaboratorData } = await import("./collaborators");
  const { and, eq } = await import("drizzle-orm");
  const { db } = await import("@/db/client");
  const { signatureTemplateVersions, signatureTemplates } = await import("./db");
  const [collaboratorData, published] = await Promise.all([
    getCollaboratorData(scope),
    db.select({ companyId: signatureTemplates.companyId, type: signatureTemplates.type })
      .from(signatureTemplateVersions)
      .innerJoin(signatureTemplates, and(
        eq(signatureTemplates.id, signatureTemplateVersions.templateId),
        eq(signatureTemplates.organizationId, scope.organizationId),
      ))
      .where(and(
        eq(signatureTemplateVersions.organizationId, scope.organizationId),
        eq(signatureTemplateVersions.status, "published"),
      )),
  ]);
  const publishedProducts: Record<string, Product[]> = {};
  for (const row of published) {
    publishedProducts[row.companyId] = [...(publishedProducts[row.companyId] ?? []), row.type];
  }
  return { ...collaboratorData, publishedProducts };
}

export async function previewGeneration(scope: AdminScope, input: GenerationRequest): Promise<GenerationPreview> {
  const { and, eq, inArray } = await import("drizzle-orm");
  const { db } = await import("@/db/client");
  const { signatureCollaboratorCompanies, signatureCollaborators, signatureCompanies, signatureTemplateVersions, signatureTemplates } = await import("./db");
  const [company] = await db.select().from(signatureCompanies).where(and(eq(signatureCompanies.id, input.companyId), eq(signatureCompanies.organizationId, scope.organizationId), eq(signatureCompanies.active, true))).limit(1);
  if (!company) throw new Error("La empresa no está disponible.");
  const people = await db.select({
    id: signatureCollaborators.id,
    employeeNumber: signatureCollaborators.employeeNumber,
    fullName: signatureCollaborators.fullName,
    email: signatureCollaborators.email,
    phone: signatureCollaborators.phone,
    companyId: signatureCollaboratorCompanies.companyId,
    active: signatureCollaboratorCompanies.active,
  }).from(signatureCollaborators).innerJoin(signatureCollaboratorCompanies, and(
    eq(signatureCollaboratorCompanies.collaboratorId, signatureCollaborators.id),
    eq(signatureCollaboratorCompanies.organizationId, scope.organizationId),
  )).where(and(eq(signatureCollaborators.organizationId, scope.organizationId), eq(signatureCollaboratorCompanies.companyId, input.companyId), inArray(signatureCollaborators.id, input.collaboratorIds)));
  const versions = await db.select({
    type: signatureTemplates.type,
    id: signatureTemplateVersions.id,
  }).from(signatureTemplateVersions).innerJoin(signatureTemplates, and(
    eq(signatureTemplates.id, signatureTemplateVersions.templateId),
    eq(signatureTemplates.organizationId, scope.organizationId),
    eq(signatureTemplates.companyId, input.companyId),
  )).where(and(eq(signatureTemplateVersions.organizationId, scope.organizationId), eq(signatureTemplateVersions.status, "published")));
  const templateVersionIds = Object.fromEntries(versions.map(version => [version.type, version.id])) as Partial<Record<Product, string>>;
  const selection: GenerationSelectionInput = {
    ...input,
    collaborators: people,
    templates: { signature: Boolean(templateVersionIds.signature), profile: Boolean(templateVersionIds.profile) },
    maxBatchSize: 300,
  };
  const valid = validateGenerationSelection(selection);
  if (!valid.ok) throw new Error(valid.issues.join(" "));
  const confirmation = validateGenerationConfirmation(input);
  if (!confirmation.ok) throw new Error(confirmation.issues.join(" "));
  const requestKey = createHash("sha256").update(JSON.stringify({
    organizationId: scope.organizationId,
    userId: scope.userId,
    companyId: input.companyId,
    collaboratorIds: [...input.collaboratorIds].sort(),
    products: [...input.products].sort(),
    templateVersionIds: Object.fromEntries(Object.entries(templateVersionIds).sort(([left], [right]) => left.localeCompare(right))),
    collaborators: [...people].sort((left, right) => left.id.localeCompare(right.id)),
    deliveryMode: input.deliveryMode,
    channel: input.channel,
  })).digest("hex");
  return { snapshot: buildGenerationSnapshot(selection), templateVersionIds, recipients: people.map(person => person.email), requestKey };
}

export async function enqueueGeneration(scope: AdminScope, preview: GenerationPreview, confirmation: GenerationConfirmation): Promise<{ jobId: string }> {
  const valid = validateGenerationConfirmation(confirmation);
  if (!valid.ok) throw new Error(valid.issues.join(" "));
  const { db } = await import("@/db/client");
  const { and, eq, sql } = await import("drizzle-orm");
  const { signatureJobs, signatureJobItems } = await import("./db");
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${preview.requestKey}, 0))`);
    const [existing] = await tx.select({ id: signatureJobs.id })
      .from(signatureJobs)
      .where(and(
        eq(signatureJobs.organizationId, scope.organizationId),
        eq(signatureJobs.createdBy, scope.userId),
        sql`${signatureJobs.snapshot}->>'requestKey' = ${preview.requestKey}`,
      ))
      .limit(1);
    if (existing) return { jobId: existing.id };
    const jobSnapshot = { ...preview.snapshot, templateVersionIds: preview.templateVersionIds, recipients: preview.recipients, requestKey: preview.requestKey };
    const [job] = await tx.insert(signatureJobs).values({
      organizationId: scope.organizationId,
      companyId: preview.snapshot.companyId,
      createdBy: scope.userId,
      deliveryMode: confirmation.deliveryMode,
      channel: confirmation.channel,
      snapshot: jobSnapshot,
    }).returning({ id: signatureJobs.id });
    if (!job) throw new Error("No se pudo crear la generación.");
    for (const collaboratorId of preview.snapshot.collaboratorIds) {
      for (const product of preview.snapshot.products) {
        const templateVersionId = preview.templateVersionIds[product];
        if (!templateVersionId) throw new Error("Falta una plantilla publicada.");
        const collaborator = preview.snapshot.collaborators.find(person => person.id === collaboratorId);
        if (!collaborator) throw new Error("Falta el snapshot de un colaborador.");
        await tx.insert(signatureJobItems).values({
          organizationId: scope.organizationId,
          jobId: job.id,
          collaboratorId,
          companyId: preview.snapshot.companyId,
          templateVersionId,
          type: product,
          snapshot: { ...collaborator, type: product, templateVersionId },
        });
      }
    }
    return { jobId: job.id };
  });
}
