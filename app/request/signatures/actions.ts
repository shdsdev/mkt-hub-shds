"use server";

import {
  getExternalRequestFormData,
  requestExternalConfirmation,
  confirmExternalRequest,
  readExternalTracking,
  readExternalTrackingByToken,
  requestExternalTrackingCode,
  requestExternalVerificationCode,
  submitExternalRequestWithSession,
  submitExternalCorrection,
  submitExternalCorrectionByToken,
  validateExternalRequestInput,
  verifyExternalTrackingCode,
  verifyExternalVerificationCode,
  toPublicExternalRequestError,
} from "@/modules/signatures";

export async function requestExternalVerificationCodeAction(formToken: string, email: string) {
  try {
    await requestExternalVerificationCode(formToken, email);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo enviar el código." };
  }
}

export async function requestExternalConfirmationAction(formToken: string, email: string, rawInput: unknown) {
  try {
    const form = await getExternalRequestFormData(formToken);
    if (!form) return { ok: false as const, error: "La liga no está disponible." };
    const input = validateExternalRequestInput(rawInput, {
      companyIds: new Set(form.companies.map(company => company.id)),
      availableProducts: form.settings.availableProducts as ("signature" | "profile")[],
      maxPeople: 100,
    });
    const result = await requestExternalConfirmation(formToken, email, input);
    return { ok: true as const, ...result };
  } catch (error) {
    return { ok: false as const, error: toPublicExternalRequestError(error, "No se pudo enviar el enlace de confirmación.") };
  }
}

export async function confirmExternalRequestAction(confirmationToken: string) {
  try {
    return { ok: true as const, ...(await confirmExternalRequest(confirmationToken)) };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "La liga de confirmación no es válida o ya expiró." };
  }
}

export async function verifyExternalVerificationCodeAction(formToken: string, email: string, code: string) {
  try {
    const result = await verifyExternalVerificationCode(formToken, email, code);
    return { ok: true as const, ...result };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "El código no es válido o ya expiró." };
  }
}

export async function submitExternalSignatureRequestAction(formToken: string, sessionToken: string, rawInput: unknown) {
  try {
    const form = await getExternalRequestFormData(formToken);
    if (!form) return { ok: false as const, error: "La liga no está disponible." };
    const input = validateExternalRequestInput(rawInput, {
      companyIds: new Set(form.companies.map(company => company.id)),
      availableProducts: form.settings.availableProducts as ("signature" | "profile")[],
      maxPeople: 100,
    });
    const result = await submitExternalRequestWithSession(formToken, sessionToken, input);
    return { ok: true as const, ...result };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo enviar la solicitud." };
  }
}

export async function requestExternalTrackingCodeAction(trackingToken: string, email: string) {
  try {
    await requestExternalTrackingCode(trackingToken, email);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo enviar el código." };
  }
}

export async function verifyExternalTrackingCodeAction(trackingToken: string, email: string, code: string) {
  try {
    const result = await verifyExternalTrackingCode(trackingToken, email, code);
    return { ok: true as const, ...result };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "El código no es válido o ya expiró." };
  }
}

export async function readExternalTrackingAction(trackingToken: string, sessionToken: string) {
  try {
    return { ok: true as const, view: await readExternalTracking(trackingToken, sessionToken) };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo consultar la solicitud." };
  }
}

export async function readExternalTrackingByTokenAction(trackingToken: string) {
  try {
    return { ok: true as const, view: await readExternalTrackingByToken(trackingToken) };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo consultar la solicitud." };
  }
}

export async function submitExternalCorrectionAction(
  trackingToken: string,
  sessionToken: string,
  lineId: string,
  input: { email: string; position: string },
) {
  try {
    await submitExternalCorrection(trackingToken, sessionToken, lineId, input);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo enviar la corrección." };
  }
}

export async function submitExternalCorrectionByTokenAction(
  trackingToken: string,
  lineId: string,
  input: { email: string; position: string },
) {
  try {
    await submitExternalCorrectionByToken(trackingToken, lineId, input);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo enviar la corrección." };
  }
}
