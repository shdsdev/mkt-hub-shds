"use server";

import { revalidatePath } from "next/cache";
import { advanceGenerationProgress, decideExternalRequestLine, deliverCompletedSignatureJob, generateExternalRequestLine, getExternalRequestInbox, requireSignatureAdmin } from "@/modules/signatures";

export async function readExternalRequestInboxAction() {
  try {
    return { ok: true as const, rows: await getExternalRequestInbox(await requireSignatureAdmin()) };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudieron actualizar las solicitudes." };
  }
}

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

export async function retrySignatureDeliveryAction(jobId: string) {
  try {
    const result = await deliverCompletedSignatureJob(await requireSignatureAdmin(), jobId);
    revalidatePath("/utilities/signatures/requests");
    return { ok: true as const, status: result.status };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo reintentar el envío." };
  }
}

export async function advanceExternalRequestGenerationAction(jobId: string) {
  try {
    const data = await advanceGenerationProgress(await requireSignatureAdmin(), jobId);
    revalidatePath("/utilities/signatures/requests");
    return { ok: true as const, data };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo avanzar la generación." };
  }
}
