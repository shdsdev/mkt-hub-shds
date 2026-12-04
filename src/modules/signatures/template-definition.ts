import type { TemplateScene } from "./types";

// The definition is already protected by the published-version immutability trigger.
// Keep display metadata alongside the frozen scene without changing its render hash.
export function buildNamedTemplateDefinition(scene: TemplateScene, name: string) {
  return { ...scene, templateName: name.trim() };
}

export function readTemplateVersionName(
  definition: Record<string, unknown>,
  status: "draft" | "published" | "archived" | "deleted",
  draftName: string,
): string {
  const name = definition.templateName;
  if (typeof name === "string" && name.trim()) return name.trim();
  return status === "draft" ? draftName : "Publicación anterior sin nombre guardado";
}
