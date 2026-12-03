"use server";

import { advanceGenerationProgress, enqueueGeneration, previewGeneration, requireSignatureAdmin, SignatureError } from "@/modules/signatures";
import type { GenerationProgress, GenerationRequest } from "@/modules/signatures";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function safe<T>(work: () => Promise<T>): Promise<Result<T>> {
  try { return { ok: true, data: await work() }; }
  catch (error) { return { ok: false, error: error instanceof SignatureError ? error.message : error instanceof Error ? error.message : "No se pudo completar la generación." }; }
}

export async function enqueueGenerationAction(input: GenerationRequest): Promise<Result<{ jobId: string }>> {
  return safe(async () => {
    if (!uuid.test(input.companyId) || input.collaboratorIds.some(id => !uuid.test(id))) throw new Error("La selección no es válida.");
    if (input.collaboratorIds.length > 300) throw new Error("El lote no puede superar 300 colaboradores.");
    const scope = await requireSignatureAdmin();
    const preview = await previewGeneration(scope, input);
    return enqueueGeneration(scope, preview, input);
  });
}

export async function advanceGenerationAction(jobId: string): Promise<Result<GenerationProgress>> {
  return safe(async () => {
    if (!uuid.test(jobId)) throw new Error("La generación no es válida.");
    return advanceGenerationProgress(await requireSignatureAdmin(), jobId);
  });
}
