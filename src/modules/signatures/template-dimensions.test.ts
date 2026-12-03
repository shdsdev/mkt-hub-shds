import { describe, expect, it } from "vitest";
import { resizeTemplateCanvas, templateSizePresets, validateBackgroundSize } from "./template-dimensions";
import type { TemplateScene } from "./types";

const scene: TemplateScene = {
  width: 400, height: 100, backgroundAssetId: "background",
  fields: [{ id: "name", key: "fullName", required: true, x: 24, y: 20, width: 300, height: 28, fontAssetId: "font", fontSize: 18, color: "#FFFFFF", align: "left" }],
};

describe("template dimensions", () => {
  it("offers the approved signature and profile presets", () => {
    expect(templateSizePresets.signature.map(size => [size.width, size.height])).toEqual([[400, 100], [600, 150], [600, 200]]);
    expect(templateSizePresets.profile.map(size => [size.width, size.height])).toEqual([[1080, 1080]]);
  });
  it.each([[600, 200], [750, 180], [4096, 4096]])("changes the canvas to %sx%s without changing its fields or original scene", (width, height) => {
    const result = resizeTemplateCanvas(scene, width, height);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.scene).toMatchObject({ width, height });
      expect(result.scene.fields).toEqual(scene.fields);
      expect(result.scene.backgroundAssetId).toBe(scene.backgroundAssetId);
    }
    expect(scene.width).toBe(400);
  });
  it.each([[0, 100], [400, -1], [4097, 100], [600.5, 100], [NaN, 100], [400, Infinity]])("rejects invalid dimensions %sx%s", (width, height) => {
    expect(resizeTemplateCanvas(scene, width, height).ok).toBe(false);
  });
  it("rejects shrinking past existing fields instead of silently moving or cropping them", () => {
    expect(resizeTemplateCanvas(scene, 300, 100)).toMatchObject({ ok: false, message: expect.stringContaining("fuera") });
    expect(resizeTemplateCanvas(scene, 400, 30)).toMatchObject({ ok: false });
  });
  it("requires an exact background match, even when the aspect ratio is the same", () => {
    expect(validateBackgroundSize(scene, { width: 400, height: 100 })).toBeNull();
    expect(validateBackgroundSize(scene, { width: 800, height: 200 })).toContain("800 × 200");
    expect(validateBackgroundSize(scene, { width: 600, height: 100 })).toContain("400 × 100");
  });
});
