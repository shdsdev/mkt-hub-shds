import { beforeAll, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { create } from "fontkit";
import { renderScene } from "./renderer";
import { layoutTextField } from "./text-layout";
import type { FieldKey, RenderAssetResolver, TemplateScene } from "./types";

const values: Record<FieldKey, string> = {
  employeeNumber: "00012",
  fullName: "José Muñoz",
  position: "Marketing",
  department: "Design",
  email: "jose@example.test",
  phone: "+525512345678",
  companyName: "Shades de México",
};

function scene(width = 400, height = 100): TemplateScene {
  return {
    width,
    height,
    backgroundAssetId: "background-v1",
    fields: [{
      id: "name",
      key: "fullName",
      required: true,
      x: 20,
      y: 20,
      width: width - 40,
      height: 40,
      fontAssetId: "font-v1",
      fontSize: 22,
      color: "#102030",
      align: "left",
    }],
  };
}

let font: Buffer;
let background: Buffer;

beforeAll(async () => {
  // Test bytes only, not a system-font lookup or production font dependency.
  const require = createRequire(import.meta.url);
  font = await readFile(join(dirname(require.resolve("next/package.json")), "dist/compiled/@vercel/og/Geist-Regular.ttf"));
  background = await sharp({ create: { width: 400, height: 100, channels: 3, background: "#ffffff" } }).png().toBuffer();
});

function assets(bg = background, fontBytes = font): RenderAssetResolver {
  return async (id) => {
    if (id === "background-v1") return bg;
    if (id === "font-v1") return fontBytes;
    throw new Error("Unknown asset");
  };
}

async function inkBounds(png: Buffer) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let minX = info.width, minY = info.height, maxX = -1, maxY = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const offset = (y * info.width + x) * info.channels;
      if (data[offset] < 200 && data[offset + 1] < 200 && data[offset + 2] < 200) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
  }
  return { minX, minY, maxX, maxY };
}

describe("signature scene renderer", () => {
  it("renders accented text from font bytes into a 400 × 100 PNG", async () => {
    const result = await renderScene(scene(), values, assets());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(await sharp(result.png).metadata()).toMatchObject({ format: "png", width: 400, height: 100 });
    const ink = await inkBounds(result.png);
    expect(ink.maxX).toBeGreaterThan(ink.minX);
    expect(ink.minX).toBeGreaterThanOrEqual(20);
    expect(ink.maxX).toBeLessThan(380);
    expect(ink.minY).toBeGreaterThanOrEqual(20);
    expect(ink.maxY).toBeLessThan(60);
  });

  it("keeps small server-rendered glyphs visually legible without changing their font size", () => {
    const parsed = create(font);
    expect("layout" in parsed).toBe(true);
    if (!("layout" in parsed)) return;
    const outline = layoutTextField(scene().fields[0], "Javier Enriquez Reyes", parsed);
    expect(outline.ok).toBe(true);
    if (outline.ok) {
      expect(outline.svg).toContain('stroke="#102030"');
      expect(outline.svg).toContain('stroke-linejoin="round"');
      expect(outline.svg).toContain('vector-effect="non-scaling-stroke"');
    }
  });

  it("keeps accents instead of replacing the supplied text", async () => {
    const accented = await renderScene(scene(), values, assets());
    const plain = await renderScene(scene(), { ...values, fullName: "Jose Munoz" }, assets());
    expect(accented.ok && plain.ok).toBe(true);
    if (accented.ok && plain.ok) expect(accented.png.equals(plain.png)).toBe(false);
  });

  it("renders a 1080 × 1080 profile without changing its canvas", async () => {
    const bg = await sharp({ create: { width: 1080, height: 1080, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const result = await renderScene(scene(1080, 1080), values, assets(bg));
    expect(result.ok).toBe(true);
    if (result.ok) expect(await sharp(result.png).metadata()).toMatchObject({ width: 1080, height: 1080 });
  });

  it("blocks a long name rather than shrinking or cutting it", async () => {
    const result = await renderScene(scene(), { ...values, fullName: "W".repeat(80) }, assets());
    expect(result).toMatchObject({ ok: false, issues: [{ code: "text_overflow", fieldId: "name" }] });
  });

  it("blocks a field that is too short for the font's line height", async () => {
    const input = scene();
    input.fields[0].height = 5;
    expect(await renderScene(input, values, assets())).toMatchObject({
      ok: false, issues: [{ code: "text_overflow", fieldId: "name" }],
    });
  });

  it("reports a missing required field without generating a partial image", async () => {
    expect(await renderScene(scene(), { ...values, fullName: " " }, assets())).toMatchObject({
      ok: false, issues: [{ code: "missing_required", fieldId: "name" }],
    });
  });

  it("allows empty optional fields", async () => {
    const input = scene();
    input.fields[0].required = false;
    const result = await renderScene(input, { ...values, fullName: "" }, assets());
    expect(result.ok).toBe(true);
    if (result.ok) expect((await inkBounds(result.png)).maxX).toBe(-1);
  });

  it("reports an unavailable font instead of using an installed substitute", async () => {
    const input = scene();
    input.fields[0].fontAssetId = "missing";
    expect(await renderScene(input, values, assets())).toMatchObject({
      ok: false, issues: [{ code: "missing_font", fieldId: "name" }],
    });
  });

  it("rejects invalid font bytes", async () => {
    expect(await renderScene(scene(), values, assets(background, Buffer.from("not a font")))).toMatchObject({
      ok: false, issues: [{ code: "invalid_font", fieldId: "name" }],
    });
  });

  it("reports unsupported characters instead of rendering missing-glyph boxes", async () => {
    expect(await renderScene(scene(), { ...values, fullName: "José 🦄" }, assets())).toMatchObject({
      ok: false, issues: [{ code: "unsupported_glyph", fieldId: "name" }],
    });
  });

  it("does not interpret collaborator text as SVG markup", async () => {
    const result = await renderScene(scene(), { ...values, fullName: "<svg> & José" }, assets());
    expect(result.ok).toBe(true);
    if (result.ok) expect((await inkBounds(result.png)).maxX).toBeGreaterThan(20);
  });

  it("places left, center and right aligned text inside the same field", async () => {
    const bounds = [];
    for (const align of ["left", "center", "right"] as const) {
      const input = scene();
      input.fields[0].align = align;
      const result = await renderScene(input, values, assets());
      expect(result.ok).toBe(true);
      if (result.ok) bounds.push(await inkBounds(result.png));
    }
    expect(bounds).toHaveLength(3);
    expect(bounds[1].minX).toBeGreaterThan(bounds[0].minX);
    expect(bounds[2].minX).toBeGreaterThan(bounds[1].minX);
    expect(bounds[2].maxX).toBeLessThan(380);
  });

  it("preserves explicit line breaks when the field has enough height", async () => {
    const input = scene();
    input.fields[0].height = 75;
    const result = await renderScene(input, { ...values, fullName: "José\nMuñoz" }, assets());
    expect(result.ok).toBe(true);
    if (result.ok) {
      const bounds = await inkBounds(result.png);
      expect(bounds.maxY - bounds.minY).toBeGreaterThan(25);
      expect(bounds.maxY).toBeLessThan(95);
    }
  });

  it("accepts exact-fit metrics but rejects a field one hundredth of a pixel narrower", async () => {
    // Pinned specimen: A advances 668/1000 em; font line height is 1300/1000 em.
    const input = scene();
    Object.assign(input.fields[0], { fontSize: 20, width: 13.36, height: 26 });
    expect((await renderScene(input, { ...values, fullName: "A" }, assets())).ok).toBe(true);
    input.fields[0].width = 13.35;
    expect(await renderScene(input, { ...values, fullName: "A" }, assets())).toMatchObject({
      ok: false, issues: [{ code: "text_overflow", fieldId: "name" }],
    });
  });

  it("includes the negative side bearing rather than measuring advance alone", async () => {
    // Geist j advances 260 units but starts at -5: it needs 265 units, not 260.
    const input = scene();
    Object.assign(input.fields[0], { fontSize: 20, width: 5.2, height: 30 });
    expect(await renderScene(input, { ...values, fullName: "j" }, assets())).toMatchObject({
      ok: false, issues: [{ code: "text_overflow", fieldId: "name" }],
    });
    input.fields[0].width = 5.3;
    const result = await renderScene(input, { ...values, fullName: "j" }, assets());
    expect(result.ok).toBe(true);
    if (result.ok) expect((await inkBounds(result.png)).minX).toBeGreaterThanOrEqual(20);
  });

  it("measures leading and trailing spaces without silently trimming them", async () => {
    const input = scene();
    Object.assign(input.fields[0], { fontSize: 20, width: 20 });
    expect(await renderScene(input, { ...values, fullName: " A " }, assets())).toMatchObject({
      ok: false, issues: [{ code: "text_overflow", fieldId: "name" }],
    });
  });

  it("counts blank lines toward vertical overflow", async () => {
    const input = scene();
    Object.assign(input.fields[0], { fontSize: 20, height: 60 });
    expect(await renderScene(input, { ...values, fullName: "A\n\nA" }, assets())).toMatchObject({
      ok: false, issues: [{ code: "text_overflow", fieldId: "name" }],
    });
  });

  it("renders CRLF and LF line endings identically", async () => {
    const input = scene();
    input.fields[0].height = 75;
    const lf = await renderScene(input, { ...values, fullName: "José\nMuñoz" }, assets());
    const crlf = await renderScene(input, { ...values, fullName: "José\r\nMuñoz" }, assets());
    expect(lf.ok && crlf.ok).toBe(true);
    if (lf.ok && crlf.ok) expect(lf.png.equals(crlf.png)).toBe(true);
  });

  it("reports malformed font tables even when the TTF header is valid", async () => {
    const malformed = Buffer.alloc(32);
    malformed.writeUInt32BE(0x00010000);
    expect(await renderScene(scene(), values, assets(background, malformed))).toMatchObject({
      ok: false, issues: [{ code: "invalid_font", fieldId: "name" }],
    });
  });

  it("rejects font collections without selecting a face implicitly", async () => {
    const collection = Buffer.alloc(32);
    collection.write("ttcf");
    expect(await renderScene(scene(), values, assets(background, collection))).toMatchObject({
      ok: false, issues: [{ code: "invalid_font", fieldId: "name" }],
    });
  });

  it("rejects oversized font bytes before parsing", async () => {
    const oversized = Buffer.alloc(8 * 1024 * 1024 + 1);
    oversized.writeUInt32BE(0x00010000);
    expect(await renderScene(scene(), values, assets(background, oversized))).toMatchObject({
      ok: false, issues: [{ code: "invalid_font", fieldId: "name" }],
    });
  });

  it("rejects oversized background bytes before decoding", async () => {
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 1);
    background.copy(oversized);
    expect(await renderScene(scene(), values, assets(oversized))).toMatchObject({
      ok: false, issues: [{ code: "invalid_background" }],
    });
  });

  it("rejects more than 32 fields before resolving any assets", async () => {
    const input = scene();
    input.fields = Array.from({ length: 33 }, (_, index) => ({ ...input.fields[0], id: `field-${index}` }));
    const resolver: RenderAssetResolver = async () => { throw new Error("Must not resolve invalid scenes"); };
    expect(await renderScene(input, values, resolver)).toMatchObject({
      ok: false, issues: [{ code: "invalid_scene" }],
    });
  });

  it("rejects excessive text before shaping font outlines", async () => {
    expect(await renderScene(scene(), { ...values, fullName: "A".repeat(2001) }, assets())).toMatchObject({
      ok: false, issues: [{ code: "text_overflow", fieldId: "name" }],
    });
  });

  it.each([
    { width: 0 },
    { width: 50000 },
    { height: Number.NaN },
    { width: 0.5 },
  ])("rejects an invalid or excessive canvas before resolving assets: %j", async (change) => {
    const resolver: RenderAssetResolver = async () => { throw new Error("Must not resolve invalid scenes"); };
    expect(await renderScene({ ...scene(), ...change }, values, resolver)).toMatchObject({
      ok: false, issues: [{ code: "invalid_scene" }],
    });
  });

  it("rejects a field extending beyond the canvas", async () => {
    const input = scene();
    input.fields[0].x = 390;
    expect(await renderScene(input, values, assets())).toMatchObject({ ok: false, issues: [{ code: "invalid_scene" }] });
  });

  it("rejects non-finite field coordinates", async () => {
    const input = scene();
    input.fields[0].fontSize = Number.NaN;
    expect(await renderScene(input, values, assets())).toMatchObject({ ok: false, issues: [{ code: "invalid_scene" }] });
  });

  it("does not stretch a background whose dimensions differ from the canvas", async () => {
    const bg = await sharp({ create: { width: 200, height: 100, channels: 3, background: "white" } }).png().toBuffer();
    expect(await renderScene(scene(), values, assets(bg))).toMatchObject({
      ok: false, issues: [{ code: "invalid_background" }],
    });
  });

  it("rejects raw SVG backgrounds at the renderer boundary", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="100"><image href="https://example.test/private"/></svg>');
    expect(await renderScene(scene(), values, assets(svg))).toMatchObject({
      ok: false, issues: [{ code: "invalid_background" }],
    });
  });

  it("produces repeatable PNG bytes for the same frozen scene and assets", async () => {
    const first = await renderScene(scene(), values, assets());
    const second = await renderScene(scene(), values, assets());
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) expect(first.png.equals(second.png)).toBe(true);
  });
});
