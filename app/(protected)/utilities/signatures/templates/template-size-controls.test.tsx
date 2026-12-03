// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TemplateSizeControls } from "./template-size-controls";
const scene = { width: 400, height: 100, backgroundAssetId: "background", fields: [{ id: "name", key: "fullName" as const, required: true, x: 24, y: 24, width: 300, height: 28, fontAssetId: "font", fontSize: 18, color: "#FFFFFF", align: "left" as const }] };
let host: HTMLDivElement, root: Root;
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(async () => { if (root) await act(async () => root.unmount()); host?.remove(); });
async function mount() {
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  const changed = vi.fn();
  await act(async () => root.render(<TemplateSizeControls scene={scene} product="signature" onChange={changed} />));
  return changed;
}
describe("template size controls", () => {
  it("offers presets separately from the product and preserves fields", async () => {
    const changed = await mount();
    await act(async () => [...host.querySelectorAll("button")].find(button => button.textContent === "600 × 150")!.click());
    expect(changed).toHaveBeenCalledWith({ ...scene, width: 600, height: 150 });
  });
  it("applies custom dimensions explicitly and rejects clipping fields", async () => {
    const changed = await mount();
    await act(async () => [...host.querySelectorAll("button")].find(button => button.textContent === "Personalizado")!.click());
    const inputs = host.querySelectorAll("input");
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => { set.call(inputs[0], "300"); inputs[0].dispatchEvent(new Event("input", { bubbles: true })); });
    expect(changed).not.toHaveBeenCalled();
    await act(async () => [...host.querySelectorAll("button")].find(button => button.textContent === "Aplicar medidas")!.click());
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("fuera");
    expect(changed).not.toHaveBeenCalled();
    await act(async () => {
      set.call(inputs[0], "750"); inputs[0].dispatchEvent(new Event("input", { bubbles: true }));
      set.call(inputs[1], "180"); inputs[1].dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => [...host.querySelectorAll("button")].find(button => button.textContent === "Aplicar medidas")!.click());
    expect(changed).toHaveBeenCalledWith({ ...scene, width: 750, height: 180 });
  });
});
