import { describe, expect, it } from "vitest";
import { canvasPoint, moveTextField, resizeTextField } from "./editor-geometry";
import type { TemplateScene, TextField } from "./types";

const scene: TemplateScene = {
  width: 400,
  height: 100,
  backgroundAssetId: "background",
  fields: [],
};

const field: TextField = {
  id: "name",
  key: "fullName",
  required: true,
  x: 24,
  y: 20,
  width: 100,
  height: 20,
  fontAssetId: "font",
  fontSize: 18,
  color: "#FFFFFF",
  align: "left",
};

describe("signature editor geometry", () => {
  it("converts responsive pointer coordinates to scene coordinates", () => {
    expect(canvasPoint(
      { clientX: 250, clientY: 75 },
      { left: 50, top: 25, width: 800, height: 200 },
      scene,
    )).toEqual({ x: 100, y: 25 });
  });

  it("clamps movement to the scene boundaries", () => {
    expect(moveTextField(field, { x: -100, y: 100 }, scene)).toMatchObject({ x: 0, y: 80 });
  });

  it("resizes from the bottom-right edge without exceeding the scene", () => {
    expect(resizeTextField(field, "bottomRight", { x: 500, y: 500 }, scene))
      .toMatchObject({ x: 24, y: 20, width: 376, height: 80 });
  });

  it("keeps the minimum size when resizing inward", () => {
    expect(resizeTextField(field, "bottomRight", { x: -99, y: -99 }, scene))
      .toMatchObject({ width: 24, height: 16 });
  });
});
