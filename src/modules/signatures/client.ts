export { addTextField, availableFieldKeys, removeTextField } from "./editor-fields";
export { canvasPoint, moveTextField, resizeTextField } from "./editor-geometry";
export { validateTemplateEditorPrerequisites } from "./editor-validation";
export { buildEditorPreviewValues, findOverflowingFields } from "./editor-preview";
export type { EditorCollaborator, TextMeasurer } from "./editor-preview";
export { composeFullName, normalizePersonName } from "./name-normalization";
export type { FieldKey, TemplateScene, TextField } from "./types";

export type ClientCollaboratorGenerationHistory = {
  collaboratorId: string;
  jobId: string;
  itemId: string;
  companyName: string;
  type: "signature" | "profile";
  generationStatus: string;
  deliveryMode: "manual" | "automatic";
  createdAt: Date;
  completedAt: Date | null;
  lastError: string | null;
};

export function buildClientGenerationItemLog(item: {
  generationStatus: string;
  createdAt: Date;
  completedAt: Date | null;
  lastError: string | null;
}): string[] {
  const log = [
    `[${item.createdAt.toLocaleString("es-MX")}] Archivo creado.`,
    `[${item.generationStatus}] Estado actual.`,
  ];
  if (item.completedAt) log.push(`[${item.completedAt.toLocaleString("es-MX")}] Archivo completado.`);
  if (item.lastError) log.push(`Error: ${item.lastError}`);
  return log;
}
export type { GenerationProgress } from "./generation-progress-types";
export { getCompanyBadgeStyle } from "./company-color";
export { resizeTemplateCanvas, templateSizePresets, validateBackgroundSize } from "./template-dimensions";
