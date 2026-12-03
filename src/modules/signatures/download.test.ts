import { describe, expect, it } from "vitest";
import { buildRenderValues, canDownloadGenerationItem, downloadFilename, formatDownloadIssues } from "./download";

describe("manual generation download helpers", () => {
  it("uses frozen collaborator values and safe product filenames", () => {
    expect(buildRenderValues({
      employeeNumber: "00012",
      fullName: "Ana Ñandú",
      email: "ana@example.invalid",
      phone: null,
      companyName: "Shades de México",
      position: "Diseño",
      department: "Marketing",
    })).toEqual(expect.objectContaining({ employeeNumber: "00012", fullName: "Ana Ñandú", companyName: "Shades de México" }));
    expect(downloadFilename("Ana Ñandú", "signature")).toBe("ana-nandu-firma.png");
    expect(downloadFilename("A/B", "profile")).toBe("a-b-perfil.png");
  });

  it("explains renderer failures without exposing the raw JSON response", () => {
    expect(formatDownloadIssues([{ code: "text_overflow", fieldId: "email", message: "The text does not fit its field at the selected size." }])).toBe(
      "El campo email no tiene espacio suficiente en la plantilla. Edita la plantilla y vuelve a generar el archivo.",
    );
  });

  it("does not offer a download for a failed generation item", () => {
    expect(canDownloadGenerationItem("failed", false)).toBe(false);
    expect(canDownloadGenerationItem("completed", false)).toBe(true);
    expect(canDownloadGenerationItem("failed", true)).toBe(true);
  });
});
