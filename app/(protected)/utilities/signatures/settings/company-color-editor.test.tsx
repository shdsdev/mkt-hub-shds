// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CompanyColorEditor } from "./company-color-editor";
import { updateCompanyColorSettingsAction } from "./actions";

vi.mock("./actions", () => ({ updateCompanyColorSettingsAction: vi.fn() }));
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement, root: Root;
afterEach(async () => { if (root) await act(async () => root.unmount()); host?.remove(); vi.clearAllMocks(); });
const company = { id: "company", code: "CO", name: "Company", active: true, color: "#000000" };

describe("company color editor", () => {
  it("previews a changed color before saving it and allows clearing it", async () => {
    const saved = vi.fn();
    vi.mocked(updateCompanyColorSettingsAction).mockImplementation(async (_previous, form) => ({
      ok: true, company: { ...company, color: String(form.get("color")) || null },
    }));
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    await act(async () => root.render(<CompanyColorEditor company={company} onSaved={saved} />));
    const picker = host.querySelector<HTMLInputElement>('input[type="color"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(picker, "#ffffff");
      picker.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.querySelector<HTMLElement>('[data-company-id="preview"]')?.style.backgroundColor).toBe("rgb(255, 255, 255)");
    await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(saved).toHaveBeenLastCalledWith(expect.objectContaining({ id: "company", color: "#FFFFFF" }));
    expect(host.textContent).toContain("Color guardado");
    await act(async () => [...host.querySelectorAll("button")].find(button => button.textContent === "Sin color")!.click());
    await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(saved).toHaveBeenLastCalledWith(expect.objectContaining({ color: null }));
  });

  it("shows a save error without reporting success or changing the persisted badge", async () => {
    const saved = vi.fn();
    vi.mocked(updateCompanyColorSettingsAction).mockResolvedValue({ error: "No se pudo guardar." });
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    await act(async () => root.render(<CompanyColorEditor company={company} onSaved={saved} />));
    await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("No se pudo guardar");
    expect(saved).not.toHaveBeenCalled();
  });
});
