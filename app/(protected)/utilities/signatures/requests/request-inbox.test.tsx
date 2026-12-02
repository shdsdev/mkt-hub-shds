// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RequestInbox } from "./request-inbox";

const mocks = vi.hoisted(() => ({
  decideExternalRequestLineAction: vi.fn(),
  generateExternalRequestLineAction: vi.fn(),
}));

vi.mock("./actions", () => mocks);
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement | undefined;
let root: Root | undefined;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  vi.clearAllMocks();
});

const row = {
  requestId: "request-1",
  requestStatus: "submitted",
  requesterEmail: "requester@example.com",
  lineId: "line-1",
  fullName: "Ana Pérez",
  companyName: "Empresa A",
  email: "ana@example.com",
  position: "Directora",
  products: ["signature"] as ("signature" | "profile")[],
  lineStatus: "pending",
};

async function renderInbox(rows = [row]) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(<RequestInbox rows={rows} />));
}

describe("request inbox", () => {
  it("reports approval success and enables generation", async () => {
    mocks.decideExternalRequestLineAction.mockResolvedValue({ ok: true });
    await renderInbox();

    await act(async () => {
      [...(host?.querySelectorAll("button") ?? [])].find(button => button.textContent === "Aprobar")?.click();
    });

    expect(mocks.decideExternalRequestLineAction).toHaveBeenCalledWith("line-1", "approve");
    expect(host?.querySelector('[role="status"]')?.textContent).toContain("aprobada");
    expect(host?.textContent).toContain("Aprobada");
    expect([...host!.querySelectorAll("button")].find(button => button.textContent === "Generar archivo")?.disabled).toBe(false);
  });

  it("translates approved status and products into Spanish", async () => {
    await renderInbox([{ ...row, lineStatus: "approved", products: ["signature", "profile"] }]);

    expect(host?.textContent).toContain("Aprobada");
    expect(host?.textContent).not.toContain("approved");
    expect(host?.textContent).toContain("Firma y Perfil");
    expect(host?.textContent).not.toContain("signature");
  });

  it("translates the generating status", async () => {
    await renderInbox([{ ...row, lineStatus: "generating" }]);

    expect(host?.textContent).toContain("Generando");
    expect(host?.textContent).not.toContain("generating");
  });

  it("styles the approved badge and generation action visibly", async () => {
    await renderInbox([{ ...row, lineStatus: "approved" }]);

    const badge = host?.querySelector("[data-status-badge]");
    expect(badge?.className).toContain("bg-emerald");
    expect(badge?.className).toContain("text-emerald");
    expect(host?.querySelector<HTMLButtonElement>('button')?.textContent).toBe("Generar archivo");
    expect(host?.querySelector<HTMLButtonElement>('button')?.disabled).toBe(false);
  });

  it("does not leave generation actionable while it is already running", async () => {
    await renderInbox([{ ...row, lineStatus: "generating" }]);

    expect(host?.querySelector<HTMLButtonElement>('button')?.disabled).toBe(true);
  });

  it("keeps the signature navigation visible with requests active", async () => {
    await renderInbox();

    const navigation = host?.querySelector<HTMLElement>('nav[aria-label="Secciones del generador"]');
    expect(navigation).not.toBeNull();
    expect([...navigation!.children].map(child => child.textContent)).toEqual([
      "Colaboradores",
      "Solicitudes",
      "Plantillas",
      "Generaciones",
      "Historial",
      "Configuración",
    ]);
    expect(navigation?.querySelector('[aria-current="page"]')?.textContent).toBe("Solicitudes");
  });
});
