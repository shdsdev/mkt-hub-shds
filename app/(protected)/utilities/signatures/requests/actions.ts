"use server";

import { revalidatePath } from "next/cache";
import { decideExternalRequestLine, generateExternalRequestLine, requireSignatureAdmin } from "@/modules/signatures";

export async function decideExternalRequestLineAction(
  lineId: string,
  action: "approve" | "reject" | "request_correction",
  note?: string,
) {
  try {
    await decideExternalRequestLine(await requireSignatureAdmin(), { lineId, action, note });
    revalidatePath("/utilities/signatures/requests");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo actualizar la solicitud." };
  }
}

export async function generateExternalRequestLineAction(lineId: string) {
  try {
    const result = await generateExternalRequestLine(await requireSignatureAdmin(), lineId);
    revalidatePath("/utilities/signatures/requests");
    return { ok: true as const, jobId: result.jobId };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo iniciar la generación." };
  }
}
