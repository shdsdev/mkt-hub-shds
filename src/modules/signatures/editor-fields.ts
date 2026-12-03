import type { FieldKey, TemplateScene, TextField } from "./types";

const FIELD_KEYS: FieldKey[] = [
  "fullName",
  "employeeNumber",
  "email",
  "position",
  "department",
  "phone",
  "companyName",
];

export type NewTextFieldDefaults = Partial<Pick<TextField, "x" | "y" | "width" | "height" | "fontAssetId" | "fontSize" | "color" | "align" | "required">>;

export function availableFieldKeys(fields: TextField[]): FieldKey[] {
  const used = new Set(fields.map(field => field.key));
  return FIELD_KEYS.filter(key => !used.has(key));
}

export function addTextField(scene: TemplateScene, key: FieldKey, defaults: NewTextFieldDefaults): TemplateScene {
  if (!availableFieldKeys(scene.fields).includes(key)) return scene;
  const width = Math.min(defaults.width ?? 140, scene.width);
  const height = Math.min(defaults.height ?? 22, scene.height);
  const x = Math.min(defaults.x ?? 24, Math.max(0, scene.width - width));
  const y = Math.min(defaults.y ?? 24, Math.max(0, scene.height - height));
  const field: TextField = {
    id: key,
    key,
    required: defaults.required ?? false,
    x,
    y,
    width,
    height,
    fontAssetId: defaults.fontAssetId ?? "",
    fontSize: defaults.fontSize ?? 16,
    color: defaults.color ?? "#FFFFFF",
    align: defaults.align ?? "left",
  };
  return { ...scene, fields: [...scene.fields, field] };
}

export function removeTextField(scene: TemplateScene, fieldId: string): TemplateScene {
  return { ...scene, fields: scene.fields.filter(field => field.id !== fieldId) };
}
