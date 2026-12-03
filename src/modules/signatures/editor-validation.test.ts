import { describe, expect, it } from "vitest";
import { validateTemplateEditorPrerequisites } from "./editor-validation";
import type { TemplateScene } from "./types";

const scene: TemplateScene = {
  width: 400,
  height: 100,
  backgroundAssetId: "background",
  fields: [{
    id: "name",
    key: "fullName",
    required: true,
    x: 10,
    y: 10,
    width: 180,
    height: 24,
    fontAssetId: "font",
    fontSize: 16,
    color: "#FFFFFF",
    align: "left",
  }],
};

const base = {
  companyId: "company",
  backgroundAssetId: "background",
  fontAssetIds: ["font"],
  collaboratorCount: 1,
  scene,
};

describe("template editor prerequisites", () => {
  it("identifies a missing font asset", () => {
    expect(validateTemplateEditorPrerequisites({ ...base, fontAssetIds: [] }))
      .toEqual({ ok: false, message: "Carga al menos una fuente antes de guardar." });
  });

  it("identifies a missing collaborator", () => {
    expect(validateTemplateEditorPrerequisites({ ...base, collaboratorCount: 0 }))
      .toEqual({ ok: false, message: "Agrega al menos un colaborador antes de guardar o previsualizar." });
  });

  it("identifies a field without a selected font", () => {
    const invalidScene = { ...scene, fields: [{ ...scene.fields[0], fontAssetId: "" }] };
    expect(validateTemplateEditorPrerequisites({ ...base, scene: invalidScene }))
      .toEqual({ ok: false, message: "Selecciona una fuente para cada campo de la escena." });
  });

  it("accepts a complete editor state", () => {
    expect(validateTemplateEditorPrerequisites(base)).toEqual({ ok: true });
  });
});
