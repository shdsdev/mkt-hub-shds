import type { FieldKey, TemplateScene, TextField } from "./types";

export type EditorCollaborator = {
  employeeNumber: string;
  fullName: string;
  email: string;
  phone?: string | null;
  position?: string | null;
  department?: string | null;
};

export type TextMeasurer = (value: string, field: TextField) => number;

export function buildEditorPreviewValues(
  collaborator: EditorCollaborator,
  companyName: string,
): Record<FieldKey, string> {
  return {
    employeeNumber: collaborator.employeeNumber,
    fullName: collaborator.fullName,
    position: collaborator.position ?? "",
    department: collaborator.department ?? "",
    email: collaborator.email,
    phone: collaborator.phone ?? "",
    companyName,
  };
}

export function findOverflowingFields(
  scene: TemplateScene,
  values: Partial<Record<FieldKey, string>>,
  measureText: TextMeasurer,
): string[] {
  return scene.fields
    .filter(field => measureText(values[field.key] ?? "", field) > field.width)
    .map(field => field.id);
}
