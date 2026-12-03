"use server";

import { revalidatePath } from "next/cache";
import { deleteAsset, parseAssetUploadForm, readBackgroundSize, requireSignatureAdmin, SignatureError, storeAsset } from "@/modules/signatures";
import type { UploadedSignatureAsset } from "@/modules/signatures";

export async function uploadSignatureAssetAction(formData: FormData): Promise<{ ok: true; asset: UploadedSignatureAsset } | { ok: false; error: string }> {
  try {
    const scope = await requireSignatureAdmin();
    const asset = await parseAssetUploadForm(formData);
    const stored = await storeAsset(scope, asset);
    revalidatePath("/utilities/signatures/templates");
    // Metadata lookup failure must not misreport an already committed upload as failed.
    const dimensions = stored.kind === "background" ? await readBackgroundSize(scope, stored.id).catch(() => undefined) : undefined;
    return { ok: true, asset: {
      id: stored.id, kind: asset.kind === "font" ? "font" : "background", filename: stored.filename, mime: stored.mime,
      ...(dimensions ? { dimensions } : {}),
    } };
  } catch (error) {
    return { ok: false, error: error instanceof SignatureError || error instanceof Error ? error.message : "No se pudo cargar el archivo." };
  }
}

export async function deleteSignatureAssetAction(assetId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const scope = await requireSignatureAdmin();
    await deleteAsset(scope, assetId);
    revalidatePath("/utilities/signatures/templates");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof SignatureError || error instanceof Error ? error.message : "No se pudo eliminar el asset." };
  }
}
