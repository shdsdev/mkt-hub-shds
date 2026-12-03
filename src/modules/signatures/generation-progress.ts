import type { AdminScope } from "./asset-types";
import type { GenerationProgress } from "./generation-progress-types";

type ProgressItem = {
  id: string;
  generationStatus: string;
  artifactAssetId: string | null;
  type: string;
  snapshot: Record<string, unknown>;
  lastError: string | null;
};

export function summarizeGenerationProgress(jobId: string, items: ProgressItem[]): GenerationProgress {
  const active = new Set(["pending", "processing"]);
  const completed = items.filter(item => item.generationStatus === "completed" && item.artifactAssetId).length;
  const settled = items.filter(item => !active.has(item.generationStatus)).length;
  return {
    jobId,
    total: items.length,
    completed,
    failed: settled - completed,
    settled,
    done: settled === items.length,
    items: items.map(item => ({
      id: item.id,
      name: String(item.snapshot.fullName ?? item.snapshot.email ?? item.id),
      product: item.type,
      status: item.generationStatus,
      error: item.lastError ?? (item.generationStatus === "completed" && !item.artifactAssetId ? "No se encontró el archivo generado." : null),
      downloadUrl: item.generationStatus === "completed" && item.artifactAssetId
        ? `/utilities/signatures/history/${jobId}/items/${item.id}` : null,
    })),
  };
}

export function createGenerationProgressService(dependencies: {
  read: (scope: AdminScope, jobId: string) => Promise<{ items: ProgressItem[] }>;
  process: (target: { scope: AdminScope; jobId: string }) => Promise<unknown>;
}) {
  return async (scope: AdminScope, jobId: string): Promise<GenerationProgress> => {
    const before = summarizeGenerationProgress(jobId, (await dependencies.read(scope, jobId)).items);
    if (before.done) return before;
    await dependencies.process({ scope, jobId });
    return summarizeGenerationProgress(jobId, (await dependencies.read(scope, jobId)).items);
  };
}

export async function advanceGenerationProgress(scope: AdminScope, jobId: string): Promise<GenerationProgress> {
  const [{ getGenerationDetail }, { processNextSignatureItem }] = await Promise.all([import("./history"), import("./worker")]);
  return createGenerationProgressService({ read: getGenerationDetail, process: processNextSignatureItem })(scope, jobId);
}
