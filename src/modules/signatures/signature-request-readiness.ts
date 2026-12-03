import type { Product, TemplateScene } from "./types";

export type ExternalRequestLineMissingRequirement =
  | "signature_template"
  | "profile_template"
  | "background_asset"
  | "font_asset";

export type ExternalRequestLineReadiness = {
  ready: boolean;
  missing: ExternalRequestLineMissingRequirement[];
};

const readinessLabels: Record<ExternalRequestLineMissingRequirement, string> = {
  signature_template: "Falta publicar la plantilla de Firma.",
  profile_template: "Falta publicar la plantilla de Perfil.",
  background_asset: "Falta configurar el fondo de la plantilla.",
  font_asset: "Falta configurar la fuente de la plantilla.",
};

export function getExternalRequestLineReadinessMessage(readiness: ExternalRequestLineReadiness): string | null {
  if (readiness.ready) return null;
  return `No se puede aprobar: ${readiness.missing.map(reason => readinessLabels[reason]).join(" ")}`;
}

type PublishedTemplateCandidate = {
  type: Product;
  scene: unknown;
};

export function evaluateExternalRequestLineReadiness(
  products: Product[],
  templates: PublishedTemplateCandidate[],
  backgroundAssetIds: Set<string>,
  fontAssetIds: Set<string>,
): ExternalRequestLineReadiness {
  const missing: ExternalRequestLineMissingRequirement[] = [];
  const scenes: TemplateScene[] = [];

  for (const product of products) {
    const template = templates.find(candidate => candidate.type === product);
    if (!template) {
      missing.push(product === "signature" ? "signature_template" : "profile_template");
      continue;
    }
    const scene = template.scene as Partial<TemplateScene> | null;
    if (!scene || typeof scene !== "object" || typeof scene.backgroundAssetId !== "string" || !Array.isArray(scene.fields)) {
      missing.push("background_asset", "font_asset");
      continue;
    }
    scenes.push(scene as TemplateScene);
  }

  for (const scene of scenes) {
    if (!backgroundAssetIds.has(scene.backgroundAssetId)) missing.push("background_asset");
    for (const field of scene.fields) {
      if (!fontAssetIds.has(field.fontAssetId)) missing.push("font_asset");
    }
  }

  const uniqueMissing = [...new Set(missing)];
  return uniqueMissing.length === 0 ? { ready: true, missing: [] } : { ready: false, missing: uniqueMissing };
}
