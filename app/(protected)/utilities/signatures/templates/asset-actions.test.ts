import { beforeEach, describe, expect, it, vi } from "vitest";
import { uploadSignatureAssetAction } from "./asset-actions";
const calls = vi.hoisted(() => ({ authorize: vi.fn(), parse: vi.fn(), store: vi.fn(), size: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/modules/signatures", () => ({
  requireSignatureAdmin: calls.authorize, parseAssetUploadForm: calls.parse, storeAsset: calls.store,
  readBackgroundSize: calls.size, deleteAsset: vi.fn(), SignatureError: class extends Error {},
}));
const scope = { organizationId: "org", userId: "user" };
beforeEach(() => { vi.resetAllMocks(); calls.authorize.mockResolvedValue(scope); });
describe("detected asset upload action", () => {
  it("returns a safe background descriptor and verified dimensions", async () => {
    calls.parse.mockResolvedValue({ kind: "background" });
    calls.store.mockResolvedValue({ id: "asset", kind: "background", filename: "brand.png", mime: "image/png", storageKey: "private" });
    calls.size.mockResolvedValue({ width: 750, height: 180 });
    expect(await uploadSignatureAssetAction(new FormData())).toEqual({
      ok: true, asset: { id: "asset", kind: "background", filename: "brand.png", mime: "image/png", dimensions: { width: 750, height: 180 } },
    });
    expect(calls.store).toHaveBeenCalledWith(scope, { kind: "background" });
  });
  it("returns fonts without reading background dimensions", async () => {
    calls.parse.mockResolvedValue({ kind: "font" });
    calls.store.mockResolvedValue({ id: "font", kind: "font", filename: "font.ttf", mime: "font/ttf" });
    expect(await uploadSignatureAssetAction(new FormData())).toEqual({ ok: true, asset: { id: "font", kind: "font", filename: "font.ttf", mime: "font/ttf" } });
    expect(calls.size).not.toHaveBeenCalled();
  });
  it("does not parse or store files without authorization", async () => {
    calls.authorize.mockRejectedValue(new Error("Sin permiso"));
    expect(await uploadSignatureAssetAction(new FormData())).toEqual({ ok: false, error: "Sin permiso" });
    expect(calls.parse).not.toHaveBeenCalled();
    expect(calls.store).not.toHaveBeenCalled();
  });
});
