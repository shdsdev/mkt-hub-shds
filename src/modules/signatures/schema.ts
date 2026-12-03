import sharp from "sharp";
import { z } from "zod";
import { renderLimits } from "./scene";
import { SignatureError } from "./errors";
import type { AssetUpload } from "./asset-types";

const uploadSchema = z.object({
  kind: z.enum(["background", "font", "artifact"]),
  filename: z.string().min(1).max(160).refine((name) => !/[/\\\u0000-\u001f\u007f]/u.test(name)),
  mime: z.enum(["image/png", "image/jpeg", "font/ttf", "font/otf"]),
});

function invalid(): never {
  throw new SignatureError(400, "El archivo no tiene un formato, tamaño o contenido permitido.");
}

// Structural checks only: never invoke a font parser or decompress webfonts on upload.
function fontExtension(bytes: Buffer, mime: string): "ttf" | "otf" {
  if (bytes.length < 12 || bytes.length > renderLimits.maxFontBytes) invalid();
  const extension = bytes.readUInt32BE(0) === 0x00010000 ? "ttf"
    : bytes.toString("ascii", 0, 4) === "OTTO" ? "otf" : undefined;
  if (!extension || mime !== `font/${extension}`) invalid();
  const count = bytes.readUInt16BE(4);
  const directoryEnd = 12 + count * 16;
  if (count < 1 || count > 256 || directoryEnd > bytes.length) invalid();
  const tags = new Set<string>();
  for (let offset = 12; offset < directoryEnd; offset += 16) {
    const tag = bytes.toString("ascii", offset, offset + 4);
    const start = bytes.readUInt32BE(offset + 8), length = bytes.readUInt32BE(offset + 12);
    if (tags.has(tag) || start < directoryEnd || start + length > bytes.length) invalid();
    tags.add(tag);
  }
  if (!["head", "hhea", "hmtx", "maxp", "cmap"].every((tag) => tags.has(tag))
    || !(tags.has("glyf") && tags.has("loca") || tags.has("CFF ") || tags.has("CFF2"))) invalid();
  return extension;
}

export async function validateAssetUpload(input: AssetUpload): Promise<"png" | "jpg" | "ttf" | "otf"> {
  if (!uploadSchema.safeParse(input).success || !Buffer.isBuffer(input.bytes)) invalid();
  if (input.kind === "font") return fontExtension(input.bytes, input.mime);
  if (input.bytes.length < 8 || input.bytes.length > renderLimits.maxBackgroundBytes) invalid();
  const png = input.bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = input.bytes[0] === 0xff && input.bytes[1] === 0xd8 && input.bytes[2] === 0xff;
  if (!(png && input.mime === "image/png" || jpeg && input.mime === "image/jpeg")) invalid();
  if (input.kind === "artifact" && !png) invalid();
  try {
    const image = sharp(input.bytes, { limitInputPixels: renderLimits.maxPixels, failOn: "warning" });
    const meta = await image.metadata();
    if (!meta.width || !meta.height || meta.width > renderLimits.maxDimension
      || meta.height > renderLimits.maxDimension || (meta.pages ?? 1) !== 1) invalid();
    await image.raw().timeout({ seconds: renderLimits.rasterTimeoutSeconds }).toBuffer();
  } catch {
    invalid();
  }
  return png ? "png" : "jpg";
}
