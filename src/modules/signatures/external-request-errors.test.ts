import { describe, expect, it } from "vitest";
import { toPublicExternalRequestError } from "./external-request-errors";

describe("external request public errors", () => {
  it("does not expose database queries or parameters to external requestors", () => {
    expect(toPublicExternalRequestError(
      new Error('Failed query: insert into "signature_external_request_lines" params: secret-value'),
      "No se pudo enviar el enlace de confirmación.",
    )).toBe("No se pudo procesar la solicitud. Intenta nuevamente.");
  });

  it("keeps actionable validation messages", () => {
    expect(toPublicExternalRequestError(new Error("El correo no pertenece a un dominio autorizado."), "fallback"))
      .toBe("El correo no pertenece a un dominio autorizado.");
  });
});
