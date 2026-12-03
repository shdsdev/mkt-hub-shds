import type { Font, GlyphRun } from "fontkit";
import { renderLimits } from "./scene";
import type { RenderIssue, TextField } from "./types";

type OutlineResult = { ok: true; svg: string } | { ok: false; issue: RenderIssue };

function issue(field: TextField, code: RenderIssue["code"], message: string): OutlineResult {
  return { ok: false, issue: { code, fieldId: field.id, message } };
}

export function layoutTextField(field: TextField, text: string, font: Font): OutlineResult {
  const scale = field.fontSize / font.unitsPerEm;
  const lineHeight = (font.ascent - font.descent + font.lineGap) * scale;
  if (![scale, lineHeight, font.ascent].every(Number.isFinite) || scale <= 0 || lineHeight <= 0) {
    return issue(field, "invalid_font", "The font has invalid layout metrics.");
  }

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const runs: Array<{ run: GlyphRun; minX: number; width: number }> = [];
  let top = 0;
  let bottom = lines.length * lineHeight;

  for (const [index, line] of lines.entries()) {
    const run = font.layout(line);
    if (run.glyphs.some((glyph) => glyph.id === 0)) {
      return issue(field, "unsupported_glyph", "The selected font cannot render every character.");
    }
    const box = run.bbox;
    const hasInk = [box.minX, box.maxX, box.minY, box.maxY].every(Number.isFinite);
    const minX = hasInk ? Math.min(0, box.minX) : 0;
    const width = (Math.max(run.advanceWidth, hasInk ? box.maxX : 0) - minX) * scale;
    const baseline = font.ascent * scale + index * lineHeight;
    if (hasInk) {
      top = Math.min(top, baseline - box.maxY * scale);
      bottom = Math.max(bottom, baseline - box.minY * scale);
    }
    if (!Number.isFinite(width) || width < 0) {
      return issue(field, "invalid_font", "The font has invalid glyph metrics.");
    }
    runs.push({ run, minX, width });
  }

  if (bottom - top > field.height || runs.some((line) => line.width > field.width)) {
    return issue(field, "text_overflow", "The text does not fit its field at the selected size.");
  }

  const paths: string[] = [];
  let svgBytes = 0;
  const strokeWidth = Math.max(0.2, Math.min(0.45, field.fontSize * 0.018));
  for (const [index, { run, minX, width }] of runs.entries()) {
    const alignOffset = field.align === "center" ? (field.width - width) / 2
      : field.align === "right" ? field.width - width : 0;
    const originX = field.x + alignOffset - minX * scale;
    const baseline = field.y + font.ascent * scale + index * lineHeight - top;
    let penX = 0, penY = 0;

    for (const [glyphIndex, glyph] of run.glyphs.entries()) {
      const position = run.positions[glyphIndex];
      if (![position.xAdvance, position.yAdvance, position.xOffset, position.yOffset].every(Number.isFinite)) {
        return issue(field, "invalid_font", "The font has invalid glyph positioning.");
      }
      const d = glyph.path.toSVG();
      // No collaborator text, font metadata or user-provided markup enters this SVG.
      if (!/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]*$/.test(d)) {
        return issue(field, "invalid_font", "The font contains an invalid outline.");
      }
      if (d) {
        const x = originX + (penX + position.xOffset) * scale;
        const y = baseline - (penY + position.yOffset) * scale;
        const path = `<path d="${d}" stroke="${field.color}" stroke-width="${strokeWidth}" stroke-linejoin="round" vector-effect="non-scaling-stroke" paint-order="stroke fill" transform="translate(${x} ${y}) scale(${scale} ${-scale})"/>`;
        svgBytes += Buffer.byteLength(path);
        if (svgBytes > renderLimits.maxSvgBytes) {
          return issue(field, "invalid_font", "The font outlines exceed the rendering limit.");
        }
        paths.push(path);
      }
      penX += position.xAdvance;
      penY += position.yAdvance;
    }
  }
  return { ok: true, svg: `<g fill="${field.color}">${paths.join("")}</g>` };
}
