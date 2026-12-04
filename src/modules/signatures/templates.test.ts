import { describe, expect, it } from "vitest";
import { canDeleteTemplateVersion, createTemplateService, defaultTemplateDimensions, validateTemplateDraft } from "./templates";

const font = "11111111-1111-4111-8111-111111111111";
const background = "22222222-2222-4222-8222-222222222222";

function draft(overrides: Record<string, unknown> = {}) {
  return {
    companyId: "33333333-3333-4333-8333-333333333333",
    type: "signature" as const,
    name: "Firma corporativa",
    scene: {
      width: 400,
      height: 100,
      backgroundAssetId: background,
      fields: [{
        id: "name",
        key: "fullName" as const,
        required: true,
        x: 20,
        y: 20,
        width: 200,
        height: 30,
        fontAssetId: font,
        fontSize: 18,
        color: "#FFFFFF",
        align: "left" as const,
      }],
    },
    ...overrides,
  };
}

describe("signature template validation", () => {
  it("provides the approved default dimensions by product", () => {
    expect(defaultTemplateDimensions("signature")).toEqual({ width: 400, height: 100 });
    expect(defaultTemplateDimensions("profile")).toEqual({ width: 1080, height: 1080 });
  });

  it("only allows deleting published template versions", () => {
    expect(canDeleteTemplateVersion("published")).toBe(true);
    expect(canDeleteTemplateVersion("draft")).toBe(false);
    expect(canDeleteTemplateVersion("archived")).toBe(false);
    expect(canDeleteTemplateVersion("deleted")).toBe(false);
  });

  it("accepts a valid draft and returns a canonical scene", () => {
    const result = validateTemplateDraft(draft());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.scene.width).toBe(400);
  });

  it("rejects fields outside the canvas instead of clipping them", () => {
    const result = validateTemplateDraft(draft({
      scene: { ...draft().scene, fields: [{ ...draft().scene.fields[0], x: 300, width: 200 }] },
    }));
    expect(result).toEqual(expect.objectContaining({
      ok: false,
      issues: expect.arrayContaining([expect.objectContaining({ code: "invalid_scene" })]),
    }));
  });

  it("rejects invalid dimensions and missing required background", () => {
    const result = validateTemplateDraft(draft({
      scene: { ...draft().scene, width: 0, backgroundAssetId: "" },
    }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map(issue => issue.code)).toEqual(expect.arrayContaining(["invalid_scene", "invalid_background"]));
  });

  it("rejects a field whose sample value would overflow its box", () => {
    const result = validateTemplateDraft(draft({
      sampleValues: { fullName: "José Muñoz ".repeat(300) },
    }));
    expect(result).toEqual(expect.objectContaining({
      ok: false,
      issues: expect.arrayContaining([expect.objectContaining({ code: "text_overflow" })]),
    }));
  });

  it("does not persist an invalid draft", async () => {
    const saveDraft = async () => {
      throw new Error("must not be called");
    };
    const service = createTemplateService({
      saveDraft,
      preview: async () => ({ ok: false, issues: [] }),
      publish: async () => { throw new Error("not used"); },
    });
    await expect(service.saveDraft({ userId: "admin", organizationId: "org" }, draft({
      scene: { ...draft().scene, width: 0 },
    }))).rejects.toThrow("escena");
  });
});
