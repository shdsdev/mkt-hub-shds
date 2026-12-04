import { randomUUID } from "node:crypto";
import { and, eq, lt, or } from "drizzle-orm";
import type { AdminScope } from "./asset-types";
import { readAsset, storeAsset } from "./assets";
import { buildRenderValues, downloadFilename, formatDownloadIssues } from "./download";
import { renderInIsolatedProcess } from "./worker-renderer";

export async function processNextSignatureItem(target?: { scope: AdminScope; jobId: string }): Promise<"idle" | "completed" | "failed"> {
  const { db } = await import("@/db/client");
  const { signatureExternalRequestLines, signatureJobItems, signatureJobs, signatureTemplateVersions } = await import("./db");
  const now = new Date();
  const [candidate] = await db.select().from(signatureJobItems)
    .where(and(
      target ? and(eq(signatureJobItems.organizationId, target.scope.organizationId), eq(signatureJobItems.jobId, target.jobId)) : undefined,
      or(
      eq(signatureJobItems.generationStatus, "pending"),
      and(eq(signatureJobItems.generationStatus, "processing"), lt(signatureJobItems.leaseExpiresAt, now)),
      ),
    ))
    .orderBy(signatureJobItems.createdAt)
    .limit(1);
  if (!candidate) return "idle";
  const claimToken = randomUUID();
  const [claimed] = await db.update(signatureJobItems).set({
    generationStatus: "processing",
    claimToken,
    leaseExpiresAt: new Date(Date.now() + 60_000),
    attempts: candidate.attempts + 1,
  }).where(and(
    eq(signatureJobItems.id, candidate.id),
    or(
      eq(signatureJobItems.generationStatus, "pending"),
      and(eq(signatureJobItems.generationStatus, "processing"), lt(signatureJobItems.leaseExpiresAt, now)),
    ),
  )).returning();
  if (!claimed) return "idle";

  const [job] = await db.select().from(signatureJobs).where(eq(signatureJobs.id, claimed.jobId)).limit(1);
  const [version] = await db.select().from(signatureTemplateVersions).where(eq(signatureTemplateVersions.id, claimed.templateVersionId)).limit(1);
  if (!job || !version) {
    await db.update(signatureJobItems).set({ generationStatus: "failed", lastError: "Falta la generación o versión de plantilla." }).where(eq(signatureJobItems.id, claimed.id));
    return "failed";
  }
  try {
    const scene = version.definition as never;
    const snapshot = claimed.snapshot as Record<string, unknown>;
    const assetIds = new Set<string>([String((scene as { backgroundAssetId: string }).backgroundAssetId)]);
    for (const field of (scene as { fields: Array<{ fontAssetId: string }> }).fields) assetIds.add(field.fontAssetId);
    const assets: Record<string, Buffer> = {};
    const scope: AdminScope = { organizationId: job.organizationId, userId: job.createdBy };
    for (const assetId of assetIds) assets[assetId] = (await readAsset(scope, assetId)).bytes;
    const result = await renderInIsolatedProcess({ scene, values: buildRenderValues(snapshot), assets });
    if (!result.ok) throw new Error(formatDownloadIssues(result.issues));
    const artifact = await storeAsset(scope, {
      kind: "artifact",
      bytes: result.png,
      mime: "image/png",
      filename: downloadFilename(String(snapshot.fullName ?? ""), claimed.type),
    });
    await db.update(signatureJobItems).set({
      generationStatus: "completed",
      artifactAssetId: artifact.id,
      completedAt: new Date(),
      claimToken: null,
      leaseExpiresAt: null,
      lastError: null,
    }).where(and(eq(signatureJobItems.id, claimed.id), eq(signatureJobItems.claimToken, claimToken)));
    return "completed";
  } catch (error) {
    await db.update(signatureJobItems).set({
      generationStatus: "failed",
      lastError: error instanceof Error ? error.message.slice(0, 500) : "Error de render.",
      claimToken: null,
      leaseExpiresAt: null,
    }).where(and(eq(signatureJobItems.id, claimed.id), eq(signatureJobItems.claimToken, claimToken)));
    return "failed";
  } finally {
    const items = await db.select({ status: signatureJobItems.generationStatus }).from(signatureJobItems)
      .where(and(eq(signatureJobItems.jobId, job.id), eq(signatureJobItems.organizationId, job.organizationId)));
    const active = items.some(item => item.status === "pending" || item.status === "processing");
    const failed = items.some(item => item.status !== "completed");
    await db.update(signatureJobs).set({
      generationStatus: active ? "processing" : failed ? "failed" : "completed",
      completedAt: active ? null : new Date(),
    }).where(and(eq(signatureJobs.id, job.id), eq(signatureJobs.organizationId, job.organizationId)));
    await db.update(signatureExternalRequestLines).set({
      status: active ? "generating" : failed ? "failed" : "generated",
      updatedAt: new Date(),
    }).where(and(
      eq(signatureExternalRequestLines.organizationId, job.organizationId),
      eq(signatureExternalRequestLines.generationJobId, job.id),
    ));
    if (!active && !failed) {
      const { deliverCompletedSignatureJob } = await import("./signature-delivery");
      await deliverCompletedSignatureJob(
        { organizationId: job.organizationId, userId: job.createdBy },
        job.id,
      ).catch(error => {
        console.error("[signatures] Automatic delivery failed.", {
          jobId: job.id,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }
  }
}
