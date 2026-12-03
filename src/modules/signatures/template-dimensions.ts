import { renderLimits } from "./scene";
import type { TemplateScene } from "./types";

export const templateSizePresets = {
  signature: [{ width: 400, height: 100 }, { width: 600, height: 150 }, { width: 600, height: 200 }],
  profile: [{ width: 1080, height: 1080 }],
} as const;

export function resizeTemplateCanvas(scene: TemplateScene, width: number, height: number):
  { ok: true; scene: TemplateScene } | { ok: false; message: string } {
  if (![width, height].every(value => Number.isInteger(value) && value >= 1 && value <= renderLimits.maxDimension)
    || width * height > renderLimits.maxPixels) {
    return { ok: false, message: "Indica medidas enteras de entre 1 y 4096 píxeles por lado." };
  }
  if (scene.fields.some(field => field.x + field.width > width || field.y + field.height > height)) {
    return { ok: false, message: "Hay campos que quedarían fuera del lienzo. Reubícalos antes de reducir el tamaño." };
  }
  return { ok: true, scene: { ...scene, width, height } };
}

export function validateBackgroundSize(scene: Pick<TemplateScene, "width" | "height">, size: { width: number; height: number }) {
  return scene.width === size.width && scene.height === size.height ? null
    : `El fondo mide ${size.width} × ${size.height} px. Selecciona un fondo de ${scene.width} × ${scene.height} px; no se estira automáticamente.`;
}
