import { create, type Font } from "fontkit";
import sharp from "sharp";
import { renderLimits, validateScene } from "./scene";
import { layoutTextField } from "./text-layout";
import type { FieldKey, RenderAssetResolver, RenderIssue, RenderResult, TemplateScene } from "./types";

function failure(code: RenderIssue["code"], message: string): RenderResult {
  return { ok: false, issues: [{ code, message }] };
}

function isRaster(bytes: Buffer): boolean {
  return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    || (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff);
}

function parseFont(bytes: Buffer): Font {
  if (bytes.length > renderLimits.maxFontBytes || bytes.length < 12) {
    throw new Error("Font size is outside the supported range.");
  }
  // Collections/webfonts require a separate selection/decompression policy.
  if (bytes.readUInt32BE(0) !== 0x00010000 && bytes.toString("ascii", 0, 4) !== "OTTO") {
    throw new Error("Only single-face TTF and OTF fonts are supported.");
  }
  const font = create(bytes);
  if (!("layout" in font)) throw new Error("Font collections are not supported.");
  return font;
}

export async function renderScene(
  input: TemplateScene,
  values: Record<FieldKey, string>,
  assets: RenderAssetResolver,
): Promise<RenderResult> {
  const scene = validateScene(input);
  if (!scene) return failure("invalid_scene", "The canvas or text-field configuration is invalid.");

  let background: Buffer;
  try {
    background = await assets(scene.backgroundAssetId);
    if (!Buffer.isBuffer(background) || background.length > renderLimits.maxBackgroundBytes || !isRaster(background)) {
      return failure("invalid_background", "A bounded PNG or JPEG background is required.");
    }
    const meta = await sharp(background, { limitInputPixels: renderLimits.maxPixels, failOn: "warning" }).metadata();
    if (meta.width !== scene.width || meta.height !== scene.height
      || (meta.pages ?? 1) !== 1 || (meta.orientation ?? 1) !== 1) {
      return failure("invalid_background", "Prepare the background to match the canvas dimensions and orientation.");
    }
  } catch {
    return failure("invalid_background", "The background could not be decoded.");
  }

  const fonts = new Map<string, Font>();
  const outlines: string[] = [];
  const issues: RenderIssue[] = [];
  let totalSvgBytes = 0;

  for (const field of scene.fields) {
    const text = values[field.key];
    if (typeof text !== "string" || !text.trim()) {
      if (field.required || typeof text !== "string") {
        issues.push({ code: "missing_required", fieldId: field.id, message: "The field requires a text value." });
      }
      continue;
    }
    if (text.length > renderLimits.maxTextLength) {
      issues.push({ code: "text_overflow", fieldId: field.id, message: "The text exceeds the rendering limit." });
      continue;
    }

    let font = fonts.get(field.fontAssetId);
    if (!font) {
      let bytes: Buffer;
      try {
        bytes = await assets(field.fontAssetId);
      } catch {
        issues.push({ code: "missing_font", fieldId: field.id, message: "The selected font asset is unavailable." });
        continue;
      }
      try {
        font = parseFont(bytes);
        fonts.set(field.fontAssetId, font);
      } catch {
        issues.push({ code: "invalid_font", fieldId: field.id, message: "The selected font could not be loaded." });
        continue;
      }
    }

    try {
      const outline = layoutTextField(field, text, font);
      if (!outline.ok) {
        issues.push(outline.issue);
        continue;
      }
      totalSvgBytes += Buffer.byteLength(outline.svg);
      if (totalSvgBytes > renderLimits.maxSvgBytes) {
        return failure("render_failed", "The combined font outlines exceed the rendering limit.");
      }
      outlines.push(outline.svg);
    } catch {
      issues.push({ code: "invalid_font", fieldId: field.id, message: "The selected font could not shape this text." });
    }
  }

  if (issues.length) return { ok: false, issues };

  try {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}">${outlines.join("")}</svg>`;
    const pipeline = sharp(background, { limitInputPixels: renderLimits.maxPixels, failOn: "warning" });
    if (outlines.length) {
      pipeline.composite([{ input: Buffer.from(svg), limitInputPixels: renderLimits.maxPixels }]);
    }
    const png = await pipeline.png({ compressionLevel: 9 })
      .timeout({ seconds: renderLimits.rasterTimeoutSeconds }).toBuffer();
    return { ok: true, png, width: scene.width, height: scene.height };
  } catch {
    return failure("render_failed", "The PNG could not be rendered.");
  }
}
