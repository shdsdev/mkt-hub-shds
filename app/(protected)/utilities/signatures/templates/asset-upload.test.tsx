// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssetUpload } from "./asset-upload";
const calls = vi.hoisted(() => ({ upload: vi.fn(), refresh: vi.fn() }));
vi.mock("./asset-actions", () => ({ uploadSignatureAssetAction: calls.upload }));
vi.mock("./asset-list", () => ({ AssetList: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: calls.refresh }) }));
let root: Root, host: HTMLDivElement;
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(async () => { if (root) await act(async () => root.unmount()); host?.remove(); vi.resetAllMocks(); });
describe("automatic asset upload controls", () => {
  it("removes the type dropdown and delivers the detected asset", async () => {
    const asset = { id: "new", kind: "background" as const, filename: "new.png", mime: "image/png", dimensions: { width: 750, height: 180 } };
    const uploaded = vi.fn();
    calls.upload.mockResolvedValue({ ok: true, asset });
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    await act(async () => root.render(<AssetUpload assets={[]} onUploaded={uploaded} />));
    expect(host.querySelector('select[name="kind"]')).toBeNull();
    expect(host.querySelectorAll('input[type="file"]')).toHaveLength(1);
    expect(host.textContent).toContain("PNG");
    expect(host.textContent).toContain("TTF");
    await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(uploaded).toHaveBeenCalledWith(asset);
    expect(host.textContent).toContain("Archivo cargado: new.png");
    expect(calls.refresh).toHaveBeenCalledOnce();
  });
});
