import { describe, expect, it } from "vitest";
import { addTextField, availableFieldKeys, removeTextField } from "./editor-fields";
import type { TemplateScene } from "./types";

const scene: TemplateScene = {
  width: 400,
  height: 100,
  backgroundAssetId: "background",
  fields: [{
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
  }],
};

describe("signature editor fields", () => {
  it("lists only collaborator fields that are not already in the scene", () => {
    expect(availableFieldKeys(scene.fields)).toEqual([
      "employeeNumber",
      "email",
      "position",
      "department",
      "phone",
      "companyName",
    ]);
  });

  it("adds a field with safe defaults", () => {
    const next = addTextField(scene, "email", {
      fontAssetId: "font",
      x: 150,
      y: 40,
    });
    expect(next.fields).toHaveLength(2);
    expect(next.fields[1]).toMatchObject({
      id: "email",
      key: "email",
      required: false,
      x: 150,
      y: 40,
      width: 140,
      height: 22,
      fontAssetId: "font",
    });
  });

  it("does not add a duplicate field", () => {
    expect(addTextField(scene, "fullName", { fontAssetId: "font" })).toEqual(scene);
  });

  it("removes a field by id", () => {
    expect(removeTextField(scene, "name").fields).toEqual([]);
  });
});
