import { and, eq } from "drizzle-orm";
import type { AdminScope } from "./asset-types";
import type { FieldKey, Product, RenderResult, TemplateScene } from "./types";

const productLabels: Record<Product, string> = { signature: "firma", profile: "perfil" };

export function buildRenderValues(snapshot: Record<string, unknown>): Record<FieldKey, string> {
  return {
    employeeNumber: String(snapshot.employeeNumber ?? ""),
    fullName: String(snapshot.fullName ?? ""),
    position: String(snapshot.position ?? ""),
    department: String(snapshot.department ?? ""),
    email: String(snapshot.email ?? ""),
    phone: String(snapshot.phone ?? ""),
    companyName: String(snapshot.companyName ?? ""),
  };
}

export function downloadFilename(fullName: string, product: Product): string {
  const safe = fullName.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "colaborador";
  return `${safe}-${productLabels[product]}.png`;
}

export function formatDownloadIssues(issues: ReadonlyArray<{ code: string; fieldId?: string; message: string }>): string {
  return issues.map(issue => issue.code === "text_overflow"
    ? `El campo ${issue.fieldId ?? "de texto"} no tiene espacio suficiente en la plantilla. Edita la plantilla y vuelve a generar el archivo.`
    : issue.message).join(" ");
}

export function canDownloadGenerationItem(status: string, hasArtifact: boolean): boolean {
  return hasArtifact || status === "completed";
}

export async function renderGenerationItem(scope: AdminScope, jobId: string, itemId: string): Promise<{ result: RenderResult; filename: string }> {
  const { db } = await import("@/db/client");
  const { readAsset } = await import("./assets");
  const { renderScene } = await import("./renderer");
  const { signatureCompanies, signatureJobItems, signatureJobs, signatureTemplateVersions } = await import("./db");
  const [row] = await db.select({
    item: signatureJobItems,
    job: signatureJobs,
    company: signatureCompanies,
    version: signatureTemplateVersions,
  }).from(signatureJobItems)
    .innerJoin(signatureJobs, and(eq(signatureJobs.id, signatureJobItems.jobId), eq(signatureJobs.organizationId, scope.organizationId)))
    .innerJoin(signatureCompanies, and(eq(signatureCompanies.id, signatureJobs.companyId), eq(signatureCompanies.organizationId, scope.organizationId)))
    .innerJoin(signatureTemplateVersions, and(eq(signatureTemplateVersions.id, signatureJobItems.templateVersionId), eq(signatureTemplateVersions.organizationId, scope.organizationId)))
    .where(and(eq(signatureJobItems.id, itemId), eq(signatureJobItems.jobId, jobId), eq(signatureJobItems.organizationId, scope.organizationId)))
    .limit(1);
  if (!row) throw new Error("El archivo de generación no está disponible.");
  if (!canDownloadGenerationItem(row.item.generationStatus, Boolean(row.item.artifactAssetId))) {
    return {
      result: {
        ok: false,
        issues: [{
          code: "render_failed",
          message: "Este archivo no se generó correctamente. Corrige la plantilla y crea una nueva generación.",
        }],
      },
      filename: downloadFilename(String((row.item.snapshot as Record<string, unknown>).fullName ?? ""), row.item.type),
    };
  }
  if (row.item.artifactAssetId) {
    const stored = await readAsset(scope, row.item.artifactAssetId);
    return { result: { ok: true, png: stored.bytes, width: row.version.width, height: row.version.height }, filename: stored.filename };
  }
  const snapshot: Record<string, unknown> = { ...(row.item.snapshot as Record<string, unknown>), companyName: row.company.name };
  const scene = row.version.definition as unknown as TemplateScene;
  const result = await renderScene(scene, buildRenderValues(snapshot), async assetId => (await readAsset(scope, assetId)).bytes);
  return { result, filename: downloadFilename(String(snapshot.fullName ?? ""), row.item.type) };
}
