import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { getBackgroundSizeAction, saveTemplateDraftAction, publishTemplateAction } from "./actions";

const mocks = vi.hoisted(() => ({ authorize: vi.fn(), read: vi.fn(), save: vi.fn(), publish: vi.fn(), editor: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/modules/signatures", async () => ({
  ...await vi.importActual("@/modules/signatures/background-size"),
  ...await vi.importActual("@/modules/signatures/template-dimensions"),
  ...await vi.importActual("@/modules/signatures/scene"),
  requireSignatureAdmin: mocks.authorize, saveTemplateDraft: mocks.save, publishTemplate: mocks.publish,
  getTemplateEditorData: mocks.editor, previewTemplate: vi.fn(), SignatureError: class extends Error {},
}));
vi.mock("@/modules/signatures/assets", () => ({ readAsset: mocks.read }));
const id = "33333333-3333-4333-8333-333333333333";
const scope = { userId: "user", organizationId: "org" };
const scene = { width: 600, height: 150, backgroundAssetId: id, fields: [] };
beforeEach(() => { vi.resetAllMocks(); mocks.authorize.mockResolvedValue(scope); });

describe("template dimension actions", () => {
  it("reads background pixels using the authenticated scope", async () => {
    mocks.read.mockResolvedValue({ kind: "background", bytes: await sharp({ create: { width: 600, height: 150, channels: 4, background: "#ffffff" } }).png().toBuffer() });
    expect(await getBackgroundSizeAction(id)).toEqual({ ok: true, data: { width: 600, height: 150 } });
    expect(mocks.read).toHaveBeenCalledWith(scope, id);
  });
  it("rejects access before reading storage", async () => {
    mocks.authorize.mockRejectedValue(new Error("Sin permiso"));
    expect(await getBackgroundSizeAction(id)).toEqual({ ok: false, error: "Sin permiso" });
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("rejects mismatched backgrounds before saving or publishing", async () => {
    mocks.read.mockResolvedValue({ kind: "background", bytes: await sharp({ create: { width: 400, height: 100, channels: 4, background: "#ffffff" } }).png().toBuffer() });
    const saved = await saveTemplateDraftAction({ companyId: id, type: "signature", name: "Custom", scene });
    expect(saved).toMatchObject({ ok: false, error: expect.stringContaining("600 × 150") });
    expect(mocks.save).not.toHaveBeenCalled();
    mocks.editor.mockResolvedValue({ templates: [{ id, status: "draft", scene }] });
    expect(await publishTemplateAction(id)).toMatchObject({ ok: false, error: expect.stringContaining("600 × 150") });
    expect(mocks.publish).not.toHaveBeenCalled();
  });
  it("preserves custom dimensions when saving a matching background", async () => {
    mocks.read.mockResolvedValue({ kind: "background", bytes: await sharp({ create: { width: 600, height: 150, channels: 4, background: "#ffffff" } }).png().toBuffer() });
    mocks.save.mockResolvedValue({ id, scene });
    expect(await saveTemplateDraftAction({ companyId: id, type: "signature", name: "Custom", scene })).toMatchObject({ ok: true, data: { scene } });
  });
});
