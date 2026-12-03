import sharp from "sharp";
import { readAsset } from "./assets";
import type { AdminScope } from "./asset-types";
import { renderLimits } from "./scene";

export async function readBackgroundSize(scope: AdminScope, assetId: string) {
  const asset = await readAsset(scope, assetId);
  if (asset.kind !== "background") throw new Error("Selecciona un archivo de fondo válido.");
  const metadata = await sharp(asset.bytes, { limitInputPixels: renderLimits.maxPixels }).metadata();
  if (!metadata.width || !metadata.height || (metadata.pages ?? 1) !== 1
    || (metadata.orientation ?? 1) !== 1 || !["png", "jpeg"].includes(metadata.format ?? "")) {
    throw new Error("El fondo no tiene dimensiones o formato válidos.");
  }
  return { width: metadata.width, height: metadata.height };
}
