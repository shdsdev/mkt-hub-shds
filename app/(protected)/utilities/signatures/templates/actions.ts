"use server";

import { revalidatePath } from "next/cache";
import { deletePublishedTemplateVersion, getTemplateEditorData, previewTemplate, publishTemplate, requireSignatureAdmin, saveTemplateDraft, updatePublishedTemplate, SignatureError, readBackgroundSize, validateBackgroundSize, validateScene } from "@/modules/signatures";
import type { TemplateDraftInput } from "@/modules/signatures";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function safe<T>(work: () => Promise<T>): Promise<Result<T>> {
  try { return { ok: true, data: await work() }; }
  catch (error) { return { ok: false, error: error instanceof SignatureError ? error.message : error instanceof Error ? error.message : "No se pudo completar la operación." }; }
}

export async function loadTemplateEditorAction(): Promise<Result<Awaited<ReturnType<typeof getTemplateEditorData>>>> {
  return safe(async () => getTemplateEditorData(await requireSignatureAdmin()));
}

export async function getBackgroundSizeAction(assetId: string): Promise<Result<{ width: number; height: number }>> {
  return safe(async () => {
    const scope = await requireSignatureAdmin();
    if (!uuid.test(assetId)) throw new Error("El fondo no es válido.");
    return readBackgroundSize(scope, assetId);
  });
}

export async function saveTemplateDraftAction(input: TemplateDraftInput): Promise<Result<Awaited<ReturnType<typeof saveTemplateDraft>>>> {
  return safe(async () => {
    if (!uuid.test(input.companyId)) throw new Error("La empresa no es válida.");
    const scope = await requireSignatureAdmin();
    const scene = validateScene(input.scene);
    if (!scene) throw new Error("La escena contiene dimensiones, campos o posiciones inválidas.");
    const mismatch = validateBackgroundSize(scene, await readBackgroundSize(scope, scene.backgroundAssetId));
    if (mismatch) throw new Error(mismatch);
    return saveTemplateDraft(scope, input);
  });
}

export async function previewTemplateAction(draftId: string, collaboratorId: string): Promise<Result<{ png: string; width: number; height: number }>> {
  return safe(async () => {
    if (!uuid.test(draftId) || !uuid.test(collaboratorId)) throw new Error("El identificador no es válido.");
    const result = await previewTemplate(await requireSignatureAdmin(), draftId, collaboratorId);
    if (!result.ok) throw new Error(result.issues.map(issue => issue.message).join(" "));
    return { png: result.png.toString("base64"), width: result.width, height: result.height };
  });
}

export async function updatePublishedTemplateAction(versionId: string, input: TemplateDraftInput): Promise<Result<Awaited<ReturnType<typeof updatePublishedTemplate>>>> {
  return safe(async () => {
    if (!uuid.test(versionId)) throw new Error("La publicación no es válida.");
    if (!uuid.test(input.companyId)) throw new Error("La empresa no es válida.");
    const scope = await requireSignatureAdmin();
    const scene = validateScene(input.scene);
    if (!scene) throw new Error("La escena contiene dimensiones, campos o posiciones inválidas.");
    const mismatch = validateBackgroundSize(scene, await readBackgroundSize(scope, scene.backgroundAssetId));
    if (mismatch) throw new Error(mismatch);
    const result = await updatePublishedTemplate(scope, versionId, input);
    revalidatePath("/utilities/signatures/templates");
    return result;
  });
}

export async function deletePublishedTemplateAction(versionId: string): Promise<Result<null>> {
  return safe(async () => {
    if (!uuid.test(versionId)) throw new Error("La publicación no es válida.");
    await deletePublishedTemplateVersion(await requireSignatureAdmin(), versionId);
    revalidatePath("/utilities/signatures/templates");
    return null;
  });
}

export async function publishTemplateAction(draftId: string): Promise<Result<Awaited<ReturnType<typeof publishTemplate>>>> {
  return safe(async () => {
    if (!uuid.test(draftId)) throw new Error("El borrador no es válido.");
    const scope = await requireSignatureAdmin();
    const editor = await getTemplateEditorData(scope);
    const draft = editor.templates?.find(template => template.id === draftId && template.status === "draft");
    if (!draft) throw new Error("El borrador no está disponible.");
    const scene = validateScene(draft.scene);
    if (!scene) throw new Error("La escena no es válida.");
    const mismatch = validateBackgroundSize(scene, await readBackgroundSize(scope, scene.backgroundAssetId));
    if (mismatch) throw new Error(mismatch);
    const result = await publishTemplate(scope, draftId);
    revalidatePath("/utilities/signatures/templates");
    return result;
  });
}
