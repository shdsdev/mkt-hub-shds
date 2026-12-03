import { describe, expect, it } from "vitest";
import { buildEditorPreviewValues, findOverflowingFields } from "./editor-preview";
import type { TemplateScene } from "./types";

const scene: TemplateScene = {
  width: 400,
  height: 100,
  backgroundAssetId: "background",
  fields: [
    {
      id: "name",
      key: "fullName",
      required: true,
      x: 10,
      y: 10,
      width: 100,
      height: 24,
      fontAssetId: "font",
      fontSize: 16,
      color: "#FFFFFF",
      align: "left",
    },
    {
      id: "email",
      key: "email",
      required: false,
      x: 10,
      y: 40,
      width: 200,
      height: 24,
      fontAssetId: "font",
      fontSize: 16,
      color: "#FFFFFF",
      align: "left",
    },
  ],
};

describe("signature editor preview", () => {
  it("maps collaborator data and company name to every preview field", () => {
    expect(buildEditorPreviewValues({
      employeeNumber: "001",
      fullName: "Ada Lovelace",
      email: "ada@example.com",
      phone: "555-0100",
      position: "Directora",
      department: "Tecnología",
    }, "Shades de México")).toEqual({
      employeeNumber: "001",
      fullName: "Ada Lovelace",
      position: "Directora",
      department: "Tecnología",
      email: "ada@example.com",
      phone: "555-0100",
      companyName: "Shades de México",
    });
  });

  it("returns only fields whose measured text exceeds their width", () => {
    expect(findOverflowingFields(scene, {
      fullName: "Ada Lovelace",
      email: "ada@example.com",
    }, (value, field) => value === "Ada Lovelace" ? field.width + 1 : field.width - 1)).toEqual(["name"]);
  });
});
