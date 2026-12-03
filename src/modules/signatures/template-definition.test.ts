import { describe, expect, it } from "vitest";
import { buildNamedTemplateDefinition, readTemplateVersionName } from "./template-definition";
import { validateScene } from "./scene";

const scene = { width: 400, height: 100, backgroundAssetId: "background", fields: [] };

describe("template version names", () => {
  it("keeps the published name independent of later draft names", () => {
    const published = buildNamedTemplateDefinition(scene, "  Firma noviembre  ");
    buildNamedTemplateDefinition(scene, "Firma diciembre");
    expect(readTemplateVersionName(published, "published", "Firma diciembre")).toBe("Firma noviembre");
    expect(readTemplateVersionName(published, "archived", "Firma diciembre")).toBe("Firma noviembre");
    expect(validateScene(published)).toEqual(scene);
  });

  it("does not pretend legacy publications have a historical name", () => {
    expect(readTemplateVersionName(scene, "published", "Nombre del borrador")).toBe("Publicación anterior sin nombre guardado");
    expect(readTemplateVersionName(scene, "draft", "Nombre del borrador")).toBe("Nombre del borrador");
  });
});
