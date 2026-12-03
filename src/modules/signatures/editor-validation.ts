import type { TemplateScene } from "./types";

export type TemplateEditorPrerequisiteInput = {
  companyId: string;
  backgroundAssetId: string;
  fontAssetIds: string[];
  collaboratorCount: number;
  scene: TemplateScene;
};

export type TemplateEditorPrerequisiteResult =
  | { ok: true }
  | { ok: false; message: string };

export function validateTemplateEditorPrerequisites(
  input: TemplateEditorPrerequisiteInput,
): TemplateEditorPrerequisiteResult {
  if (!input.companyId) return { ok: false, message: "Selecciona una empresa antes de guardar." };
  if (!input.backgroundAssetId) return { ok: false, message: "Selecciona un fondo antes de guardar." };
  if (!input.fontAssetIds.length) return { ok: false, message: "Carga al menos una fuente antes de guardar." };
  if (input.scene.fields.some(field => !input.fontAssetIds.includes(field.fontAssetId))) {
    return { ok: false, message: "Selecciona una fuente para cada campo de la escena." };
  }
  if (!input.collaboratorCount) {
    return { ok: false, message: "Agrega al menos un colaborador antes de guardar o previsualizar." };
  }
  return { ok: true };
}
