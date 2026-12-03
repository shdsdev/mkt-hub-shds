import { and, count, desc, eq } from "drizzle-orm";
import type { AdminScope } from "./asset-types";
import type { Product } from "./types";

type JobSnapshot = {
  expectedArtifactCount?: number;
  collaborators?: Array<{ id: string; fullName?: string; email?: string; companyId?: string; active?: boolean }>;
  products?: Product[];
};

export type GenerationHistoryRow = {
  id: string;
  companyName: string;
  generationStatus: string;
  deliveryStatus: string;
  deliveryMode: "manual" | "automatic";
  channel: "email" | "whatsapp";
  createdAt: Date;
  collaboratorCount: number;
  artifactCount: number;
  deliveryLabel: string;
};

export function buildGenerationItemLog(item: {
  generationStatus: string;
  createdAt: Date;
  completedAt: Date | null;
  lastError: string | null;
}): string[] {
  const log = [
    `[${item.createdAt.toLocaleString("es-MX")}] Archivo creado.`,
    `[${new Date().toLocaleString("es-MX")}] Estado: ${item.generationStatus}.`,
  ];
  if (item.completedAt) log.push(`[${item.completedAt.toLocaleString("es-MX")}] Archivo completado.`);
  if (item.lastError) log.push(`[${new Date().toLocaleString("es-MX")}] Error: ${item.lastError}`);
  return log;
}

export function summarizeGenerationJob(job: {
  id: string;
  companyName: string;
  generationStatus: string;
  deliveryStatus: string;
  deliveryMode: "manual" | "automatic";
  channel: "email" | "whatsapp";
  createdAt: Date;
  snapshot: JobSnapshot;
  itemCount: number;
}): GenerationHistoryRow {
  return {
    id: job.id,
    companyName: job.companyName,
    generationStatus: job.generationStatus,
    deliveryStatus: job.deliveryStatus,
    deliveryMode: job.deliveryMode,
    channel: job.channel,
    createdAt: job.createdAt,
    collaboratorCount: job.snapshot.collaborators?.length ?? 0,
    artifactCount: job.snapshot.expectedArtifactCount ?? job.itemCount,
    deliveryLabel: job.deliveryMode === "automatic" ? "Envío automático" : "Descarga manual",
  };
}

export async function getGenerationHistory(scope: AdminScope): Promise<GenerationHistoryRow[]> {
  const { db } = await import("@/db/client");
  const { signatureCompanies, signatureJobItems, signatureJobs } = await import("./db");
  const rows = await db.select({
    id: signatureJobs.id,
    companyName: signatureCompanies.name,
    generationStatus: signatureJobs.generationStatus,
    deliveryStatus: signatureJobs.deliveryStatus,
    deliveryMode: signatureJobs.deliveryMode,
    channel: signatureJobs.channel,
    createdAt: signatureJobs.createdAt,
    snapshot: signatureJobs.snapshot,
    itemCount: count(signatureJobItems.id),
  }).from(signatureJobs)
    .innerJoin(signatureCompanies, and(
      eq(signatureCompanies.id, signatureJobs.companyId),
      eq(signatureCompanies.organizationId, scope.organizationId),
    ))
    .leftJoin(signatureJobItems, and(
      eq(signatureJobItems.jobId, signatureJobs.id),
      eq(signatureJobItems.organizationId, scope.organizationId),
    ))
    .where(eq(signatureJobs.organizationId, scope.organizationId))
    .groupBy(signatureJobs.id, signatureCompanies.name)
    .orderBy(desc(signatureJobs.createdAt));
  return rows.map(row => summarizeGenerationJob({ ...row, itemCount: Number(row.itemCount) }));
}

export async function getGenerationDetail(scope: AdminScope, jobId: string) {
  const { db } = await import("@/db/client");
  const { signatureCompanies, signatureJobItems, signatureJobs, signatureTemplateVersions } = await import("./db");
  const [job] = await db.select({
    id: signatureJobs.id,
    companyName: signatureCompanies.name,
    generationStatus: signatureJobs.generationStatus,
    deliveryStatus: signatureJobs.deliveryStatus,
    deliveryMode: signatureJobs.deliveryMode,
    channel: signatureJobs.channel,
    createdAt: signatureJobs.createdAt,
    snapshot: signatureJobs.snapshot,
  }).from(signatureJobs)
    .innerJoin(signatureCompanies, and(
      eq(signatureCompanies.id, signatureJobs.companyId),
      eq(signatureCompanies.organizationId, scope.organizationId),
    ))
    .where(and(eq(signatureJobs.id, jobId), eq(signatureJobs.organizationId, scope.organizationId)))
    .limit(1);
  if (!job) throw new Error("La generación no está disponible.");
  const items = await db.select({
    id: signatureJobItems.id,
    collaboratorId: signatureJobItems.collaboratorId,
    type: signatureJobItems.type,
    generationStatus: signatureJobItems.generationStatus,
    artifactAssetId: signatureJobItems.artifactAssetId,
    templateVersionId: signatureJobItems.templateVersionId,
    snapshot: signatureJobItems.snapshot,
    templateVersion: signatureTemplateVersions.version,
    createdAt: signatureJobItems.createdAt,
    completedAt: signatureJobItems.completedAt,
    lastError: signatureJobItems.lastError,
  }).from(signatureJobItems)
    .innerJoin(signatureTemplateVersions, and(
      eq(signatureTemplateVersions.id, signatureJobItems.templateVersionId),
      eq(signatureTemplateVersions.organizationId, scope.organizationId),
    ))
    .where(and(eq(signatureJobItems.jobId, jobId), eq(signatureJobItems.organizationId, scope.organizationId)));
  return { ...summarizeGenerationJob({ ...job, itemCount: items.length }), snapshot: job.snapshot, items };
}
