// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssetList } from "./asset-list";
const calls = vi.hoisted(() => ({ remove: vi.fn(), size: vi.fn(), refresh: vi.fn() }));
vi.mock("./asset-actions", () => ({ deleteSignatureAssetAction: calls.remove }));
vi.mock("./actions", () => ({ getBackgroundSizeAction: calls.size }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: calls.refresh }) }));
let root: Root, host: HTMLDivElement;
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => { vi.resetAllMocks(); calls.size.mockResolvedValue({ ok: true, data: { width: 750, height: 180 } }); });
afterEach(async () => { if (root) await act(async () => root.unmount()); host?.remove(); vi.restoreAllMocks(); });
const assets = [
  { id: "background", kind: "background" as const, filename: "wide-background.png", mime: "image/png" },
  { id: "font", kind: "font" as const, filename: "corporate.ttf", mime: "font/ttf" },
];
async function mount() {
  const select = vi.fn();
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root.render(<AssetList assets={assets} selectedBackgroundId="background" onSelectBackground={select} />));
  return select;
}
describe("signature asset gallery", () => {
  it("shows complete protected thumbnails, dimensions and separate font cards", async () => {
    const select = await mount();
    const image = host.querySelector("img")!;
    expect(image?.getAttribute("src")).toContain("/api/utilities/signatures/assets/background");
    expect(image.className).toContain("object-contain");
    expect(image.getAttribute("loading")).toBe("lazy");
    expect(host.textContent).toContain("750 × 180 px");
    expect(host.textContent).toContain("corporate.ttf");
    expect(host.textContent).toContain("TTF");
    const button = host.querySelector<HTMLButtonElement>('[aria-label="Seleccionar fondo wide-background.png"]')!;
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(host.textContent).not.toContain("Fondo seleccionado");
    expect(button.querySelector('[aria-label="Fondo seleccionado"]')).toBeTruthy();
    await act(async () => button.click());
    expect(select).toHaveBeenCalledWith("background");
  });
  it("provides a visible fallback for unavailable thumbnails", async () => {
    await mount();
    await act(async () => host.querySelector("img")!.dispatchEvent(new Event("error")));
    expect(host.textContent).toContain("Miniatura no disponible");
  });
  it("retains deletion protection without selecting the background", async () => {
    const select = await mount();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    calls.remove.mockResolvedValue({ ok: false, error: "No se puede eliminar: el asset está usado por una plantilla publicada." });
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Eliminar wide-background.png"]')!.click());
    expect(select).not.toHaveBeenCalled();
    expect(host.textContent).toContain("usado por una plantilla publicada");
    expect(calls.refresh).not.toHaveBeenCalled();
  });
  it("keeps empty groups understandable", async () => {
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    await act(async () => root.render(<AssetList assets={[]} />));
    expect(host.textContent).toContain("Todavía no hay fondos");
    expect(host.textContent).toContain("Todavía no hay fuentes");
  });
});
