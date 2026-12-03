// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { GenerationScreen } from "./generation-screen";
import { advanceGenerationAction, enqueueGenerationAction } from "../generation-actions";

vi.mock("../generation-actions", () => ({ enqueueGenerationAction: vi.fn(), advanceGenerationAction: vi.fn() }));
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
});

describe("generation screen", () => {
  it("renders company selection, product availability and explicit confirmation controls", async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<GenerationScreen initialData={{
      companies: [{ id: "33333333-3333-4333-8333-333333333333", code: "SHADES", name: "Shades de México", active: true }],
      collaborators: [{ id: "11111111-1111-4111-8111-111111111111", employeeNumber: "00012", fullName: "QA Person", email: "qa@example.invalid", phone: null, positionId: null, departmentId: null, revision: 1, companies: [{ companyId: "33333333-3333-4333-8333-333333333333", active: true }] }],
      publishedProducts: { "33333333-3333-4333-8333-333333333333": ["signature"] },
    }} />));
    expect(host.querySelector("h1")?.textContent).toBe("Generaciones");
    expect(host.querySelector('[aria-label="Empresa"]')).toBeTruthy();
    expect(host.textContent).toContain("Seleccionar colaboradores");
    expect(host.textContent).not.toContain("Revisar y confirmar");
    expect(host.textContent).toContain("Generar archivos");
    expect(host.textContent).toContain("Envío automático por correo");
    expect(host.querySelector('a[href="/utilities/signatures/settings"]')?.textContent).toBe("Configuración");
    expect(host.textContent).not.toContain("Configuración · Próximamente");
  });

  it("generates in the modal and offers downloads without navigating to history", async () => {
    vi.mocked(enqueueGenerationAction).mockResolvedValueOnce({ ok: true, data: { jobId: "job-123" } });
    vi.mocked(advanceGenerationAction).mockResolvedValue({ ok: true, data: {
      jobId: "job-123", total: 1, completed: 1, failed: 0, settled: 1, done: true,
      items: [{ id: "item", name: "QA Person", product: "signature", status: "completed", error: null, downloadUrl: "/utilities/signatures/history/job-123/items/item" }],
    } });
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event("close")); };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<GenerationScreen initialData={{
      companies: [{ id: "33333333-3333-4333-8333-333333333333", code: "SHADES", name: "Shades de México", active: true }],
      collaborators: [{ id: "11111111-1111-4111-8111-111111111111", employeeNumber: "00012", fullName: "QA Person", email: "qa@example.invalid", phone: null, positionId: null, departmentId: null, revision: 1, companies: [{ companyId: "33333333-3333-4333-8333-333333333333", active: true }] }],
      publishedProducts: { "33333333-3333-4333-8333-333333333333": ["signature"] },
    }} />));
    const checkboxes = host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    const collaboratorCheckbox = checkboxes[checkboxes.length - 1];
    expect(collaboratorCheckbox).toBeTruthy();
    await act(async () => collaboratorCheckbox?.click());
    await act(async () => {
      const submit = Array.from(host?.querySelectorAll<HTMLButtonElement>("button") ?? [])
        .find(button => button.textContent?.includes("Generar archivos"));
      submit?.click();
    });
    expect(host.querySelector("dialog")?.open).toBe(true);
    expect(host.textContent).toContain("Archivos listos");
    expect(host.textContent).not.toContain("quedó en cola");
    expect(host.querySelector('dialog a[download]')?.getAttribute("href")).toBe("/utilities/signatures/history/job-123/items/item");
  });
});
