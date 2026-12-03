import { describe, expect, it } from "vitest";
import { evaluateExternalRequestLineReadiness, getExternalRequestLineReadinessMessage } from "./signature-request-readiness";

describe("external request line readiness", () => {
  it("is ready when requested published templates reference valid assets", () => {
    const result = evaluateExternalRequestLineReadiness(
      ["signature", "profile"],
      [
        { type: "signature", scene: { backgroundAssetId: "background-1", fields: [{ fontAssetId: "font-1" }] } },
        { type: "profile", scene: { backgroundAssetId: "background-2", fields: [{ fontAssetId: "font-1" }] } },
      ],
      new Set(["background-1", "background-2"]),
      new Set(["font-1"]),
    );

    expect(result).toEqual({ ready: true, missing: [] });
  });

  it("reports every missing template and asset requirement", () => {
    const result = evaluateExternalRequestLineReadiness(
      ["signature", "profile"],
      [{ type: "signature", scene: { backgroundAssetId: "missing-background", fields: [{ fontAssetId: "missing-font" }] } }],
      new Set(),
      new Set(),
    );

    expect(result).toEqual({
      ready: false,
      missing: ["profile_template", "background_asset", "font_asset"],
    });
    expect(getExternalRequestLineReadinessMessage(result)).toBe(
      "No se puede aprobar: Falta publicar la plantilla de Perfil. Falta configurar el fondo de la plantilla. Falta configurar la fuente de la plantilla.",
    );
  });
});
