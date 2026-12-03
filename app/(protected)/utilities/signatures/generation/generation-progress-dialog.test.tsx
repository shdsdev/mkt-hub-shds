// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GenerationProgressDialog } from "./generation-progress-dialog";
import { advanceGenerationAction, enqueueGenerationAction } from "../generation-actions";
import type { GenerationRequest } from "@/modules/signatures";

vi.mock("../generation-actions", () => ({ enqueueGenerationAction: vi.fn(), advanceGenerationAction: vi.fn() }));
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
const request: GenerationRequest = { companyId: "company", collaboratorIds: ["person"], products: ["signature"], deliveryMode: "manual", channel: "email", acknowledgedAutomaticEmail: false };
const done = {
  jobId: "job", total: 2, completed: 1, failed: 1, settled: 2, done: true,
  items: [
    { id: "1", name: "Ana", product: "signature", status: "completed", error: null, downloadUrl: "/utilities/signatures/history/job/items/1" },
    { id: "2", name: "Luis", product: "signature", status: "failed", error: "El correo no cabe.", downloadUrl: null },
  ],
};
let host: HTMLDivElement, root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
  vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) { this.open = true; });
  vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) { this.open = false; });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("generation progress dialog", () => {
  it("opens a blocking modal immediately and prevents dismissal while creating", async () => {
    vi.mocked(enqueueGenerationAction).mockImplementation(() => new Promise(() => {}));
    await act(async () => root.render(<GenerationProgressDialog open request={request} onClose={vi.fn()} />));
    expect(host.querySelector("dialog")?.open).toBe(true);
    expect(host.textContent).toContain("Generando archivos");
    const cancel = new Event("cancel", { cancelable: true });
    host.querySelector("dialog")!.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(host.querySelector("button")).toBeNull();
    expect(enqueueGenerationAction).toHaveBeenCalledOnce();
  });

  it("shows downloadable files and individual errors in the same modal", async () => {
    vi.mocked(enqueueGenerationAction).mockResolvedValue({ ok: true, data: { jobId: "job" } });
    vi.mocked(advanceGenerationAction).mockResolvedValue({ ok: true, data: done });
    await act(async () => root.render(<GenerationProgressDialog open request={request} onClose={vi.fn()} />));
    expect(host.textContent).toContain("2 de 2 archivos");
    expect(host.querySelector('a[href="/utilities/signatures/history/job/items/1"]')).toBeTruthy();
    expect(host.textContent).toContain("El correo no cabe.");
    expect(host.querySelectorAll("a[download]").length).toBe(1);
    expect(host.textContent).not.toContain("correos enviados");
    expect([...host.querySelectorAll("button")].some(button => button.textContent === "Cerrar")).toBe(true);
  });

  it("releases the block on timeout and resumes the same job without enqueuing again", async () => {
    vi.useFakeTimers();
    vi.mocked(enqueueGenerationAction).mockResolvedValue({ ok: true, data: { jobId: "job" } });
    vi.mocked(advanceGenerationAction).mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValue({ ok: true, data: done });
    await act(async () => root.render(<GenerationProgressDialog open request={request} onClose={vi.fn()} />));
    await act(async () => vi.advanceTimersByTimeAsync(120_000));
    expect(host.textContent).toContain("más de lo esperado");
    expect([...host.querySelectorAll("button")].some(button => button.textContent === "Cerrar")).toBe(true);
    await act(async () => [...host.querySelectorAll("button")].find(button => button.textContent === "Continuar")?.click());
    expect(enqueueGenerationAction).toHaveBeenCalledOnce();
    expect(host.textContent).toContain("2 de 2 archivos");
  });
});
