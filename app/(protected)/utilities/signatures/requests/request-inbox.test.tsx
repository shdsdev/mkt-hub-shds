// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExternalRequestInboxRow } from "@/modules/signatures";
import { RequestInbox } from "./request-inbox";

const mocks = vi.hoisted(() => ({
  decideExternalRequestLineAction: vi.fn(),
  generateExternalRequestLineAction: vi.fn(),
  advanceExternalRequestGenerationAction: vi.fn(),
  readExternalRequestInboxAction: vi.fn(),
  retrySignatureDeliveryAction: vi.fn(),
  realtimeCallback: undefined as ((payload: unknown) => void) | undefined,
  subscribe: vi.fn(),
  routerRefresh: vi.fn(),
}));

vi.mock("./actions", () => mocks);
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    channel: () => {
      const channel = {
        on: (_event: string, _filter: unknown, callback: (payload: unknown) => void) => {
          mocks.realtimeCallback = callback;
          return channel;
        },
        subscribe: mocks.subscribe,
      };
      return channel;
    },
    removeChannel: vi.fn(),
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.routerRefresh }),
}));

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";

let host: HTMLDivElement | undefined;
let root: Root | undefined;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  vi.clearAllMocks();
});

const row: ExternalRequestInboxRow = {
  requestId: "request-1",
  requestStatus: "submitted",
  requesterEmail: "requester@example.com",
  lineId: "line-1",
  generationJobId: null as string | null,
  fullName: "Ana Pérez",
  companyName: "Empresa A",
  email: "ana@example.com",
  position: "Directora",
  products: ["signature"] as ("signature" | "profile")[],
  lineStatus: "pending",
  deliveryMode: null,
  deliveryStatus: null,
  phone: "5551234567",
  extension: "42",
  submittedSnapshot: {
    givenName: "Ana",
    paternalSurname: "Pérez",
    maternalSurname: "García",
    email: "ana@example.com",
    phone: "5551234567",
    extension: "42",
    position: "Directora",
    products: ["signature"],
  },
  readiness: { ready: true as const, missing: [] },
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

  it("blocks approval and explains missing configuration for a company line", async () => {
    await renderInbox([{
      ...row,
      readiness: { ready: false as const, missing: ["signature_template"] as const },
    }]);

    const approve = [...(host?.querySelectorAll<HTMLButtonElement>("button") ?? [])]
      .find(button => button.textContent === "Aprobar");
    expect(approve?.disabled).toBe(true);
    expect(host?.textContent).toContain("No se puede aprobar");
    expect(host?.textContent).toContain("Falta publicar la plantilla de Firma.");
    expect([...host!.querySelectorAll("button")].some(button => button.textContent === "Solicitar corrección")).toBe(true);
    expect([...host!.querySelectorAll("button")].some(button => button.textContent === "Rechazar")).toBe(true);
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

  it("separates active requests from generated archived requests", async () => {
    await renderInbox([
      { ...row, lineId: "line-active", lineStatus: "pending" },
      { ...row, lineId: "line-generated", fullName: "Luis Gómez", lineStatus: "generated" },
    ]);

    const activeSection = host?.querySelector('[data-request-section="active"]');
    const archivedSection = host?.querySelector('[data-request-section="archived"]');
    expect(activeSection?.textContent).toContain("Ana Pérez");
    expect(activeSection?.textContent).not.toContain("Luis Gómez");
    expect(archivedSection?.textContent).toContain("Luis Gómez");
    expect(archivedSection?.textContent).toContain("Solicitado por: requester@example.com");
    const requesterLabel = [...(archivedSection?.querySelectorAll("p") ?? [])]
      .find(element => element.textContent?.includes("Solicitado por:"));
    expect(requesterLabel?.className).toContain("text-primary");
    expect(archivedSection?.textContent).toContain("Archivo generado");
    expect(archivedSection?.textContent).not.toContain("Aprobar");
    expect(archivedSection?.textContent).not.toContain("Rechazar");
  });

  it("does not render the archive section when no request has been generated", async () => {
    await renderInbox([{ ...row, lineStatus: "pending" }]);

    expect(host?.querySelector('[data-request-section="archived"]')).toBeNull();
    expect(host?.textContent).toContain("Solicitudes nuevas y en proceso");
  });

  it("styles the approved badge and generation action visibly", async () => {
    await renderInbox([{ ...row, lineStatus: "approved" }]);

    const badge = host?.querySelector("[data-status-badge]");
    expect(badge?.className).toContain("bg-emerald");
    expect(badge?.className).toContain("text-emerald");
    expect([...host!.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "Generar archivo")?.disabled).toBe(false);
  });

  it("does not leave generation actionable while it is already running", async () => {
    await renderInbox([{ ...row, lineStatus: "generating" }]);

    expect([...host!.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "Procesando…")?.disabled).toBe(true);
  });

  it("confirms that generation was accepted and shows processing state", async () => {
    mocks.generateExternalRequestLineAction.mockResolvedValue({ ok: true, jobId: "job-1" });
    mocks.advanceExternalRequestGenerationAction.mockImplementation(() => new Promise(() => {}));
    await renderInbox([{ ...row, lineStatus: "approved" }]);

    await act(async () => {
      [...(host?.querySelectorAll("button") ?? [])].find(button => button.textContent === "Generar archivo")?.click();
    });

    expect(host?.querySelector('[role="status"]')?.textContent).toContain("Generación aceptada");
    expect(host?.textContent).toContain("Procesando…");
  });

  it("advances the accepted generation and announces the completed file", async () => {
    mocks.generateExternalRequestLineAction.mockResolvedValue({ ok: true, jobId: "job-1" });
    mocks.advanceExternalRequestGenerationAction.mockResolvedValue({
      ok: true,
      data: { done: true, failed: 0 },
    });
    await renderInbox([{ ...row, lineStatus: "approved" }]);

    await act(async () => {
      [...(host?.querySelectorAll("button") ?? [])].find(button => button.textContent === "Generar archivo")?.click();
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(mocks.advanceExternalRequestGenerationAction).toHaveBeenCalledWith("job-1");
    expect(host?.querySelector('[role="status"]')?.textContent).toContain("Archivo generado");
    expect(host?.textContent).toContain("Archivo generado");
  });

  it("keeps another approved request actionable while one request is generating", async () => {
    mocks.generateExternalRequestLineAction.mockResolvedValue({ ok: true, jobId: "job-1" });
    mocks.advanceExternalRequestGenerationAction.mockImplementation(() => new Promise(() => {}));
    await renderInbox([
      { ...row, lineId: "line-1", lineStatus: "approved" },
      { ...row, lineId: "line-2", fullName: "Luis Gómez", lineStatus: "approved" },
    ]);

    await act(async () => {
      [...(host?.querySelectorAll("button") ?? [])]
        .find(button => button.textContent === "Generar archivo")
        ?.click();
    });

    const generateButtons = [...(host?.querySelectorAll<HTMLButtonElement>("button") ?? [])]
      .filter(button => button.textContent === "Generar archivo" || button.textContent === "Procesando…");
    expect(generateButtons).toHaveLength(2);
    expect(generateButtons[0]?.textContent).toBe("Procesando…");
    expect(generateButtons[0]?.disabled).toBe(true);
    expect(generateButtons[1]?.textContent).toBe("Generar archivo");
    expect(generateButtons[1]?.disabled).toBe(false);
  });

  it("groups multiple company lines from one request into a single request card", async () => {
    await renderInbox([
      row,
      { ...row, lineId: "line-2", companyName: "Empresa B", email: "ana-b@example.com" },
    ]);

    const activeSection = host?.querySelector('[data-request-section="active"]');
    expect(activeSection?.querySelectorAll(":scope > article")).toHaveLength(1);
    expect(activeSection?.textContent).toContain("2 empresas");
    expect(activeSection?.textContent).toContain("Empresa A");
    expect(activeSection?.textContent).toContain("Empresa B");
    expect(activeSection?.querySelectorAll("button")).toHaveLength(6);
  });

  it("announces when the generation finishes", async () => {
    mocks.readExternalRequestInboxAction.mockResolvedValue({ ok: true, rows: [{ ...row, lineStatus: "generated" }] });
    await renderInbox([{ ...row, lineStatus: "generating" }]);

    await act(async () => {
      mocks.realtimeCallback?.({ table: "signature_external_request_lines", new: { status: "generated" } });
    });

    expect(host?.querySelector('[role="status"]')?.textContent).toContain("Archivo generado");
    expect(host?.textContent).toContain("Generada");
    expect(host?.querySelector('[data-request-section="archived"]')?.textContent).toContain("Ana Pérez");
  });

  it("resumes a generation that was already processing when the inbox opens", async () => {
    mocks.advanceExternalRequestGenerationAction.mockResolvedValue({
      ok: true,
      data: { done: true, failed: 0 },
    });
    await renderInbox([{ ...row, lineStatus: "generating", generationJobId: "job-1" }]);

    await act(async () => {
      await Promise.resolve();
    });

    expect(mocks.advanceExternalRequestGenerationAction).toHaveBeenCalledWith("job-1");
    expect(host?.querySelector('[role="status"]')?.textContent).toContain("Archivo generado");
    expect(host?.textContent).toContain("Archivo generado");
  });

  it("shows a delivery failure and retries the email without regenerating files", async () => {
    mocks.retrySignatureDeliveryAction.mockResolvedValue({ ok: true, status: "submitted" });
    await renderInbox([{
      ...row,
      lineStatus: "generated",
      generationJobId: "job-1",
      deliveryMode: "automatic",
      deliveryStatus: "failed",
    }]);

    expect(host?.textContent).toContain("Envío fallido");
    const retry = [...host!.querySelectorAll("button")].find(button => button.textContent === "Reintentar envío");
    await act(async () => retry?.click());

    expect(mocks.retrySignatureDeliveryAction).toHaveBeenCalledWith("job-1");
    expect(host?.textContent).toContain("Correo aceptado por el proveedor.");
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

  it("adds a confirmed external request when Supabase emits a realtime event", async () => {
    const newRow = {
      ...row,
      requestId: "request-2",
      lineId: "line-2",
      fullName: "María García",
      email: "maria@example.com",
    };
    mocks.readExternalRequestInboxAction.mockResolvedValue({ ok: true, rows: [row, newRow] });
    await renderInbox();

    await act(async () => {
      mocks.realtimeCallback?.({ eventType: "UPDATE", new: { id: "request-2", status: "submitted" } });
    });

    expect(mocks.readExternalRequestInboxAction).toHaveBeenCalledTimes(1);
    expect(host?.textContent).toContain("María García");
    expect(mocks.routerRefresh).not.toHaveBeenCalled();
  });

  it("opens the complete request details in a modal", async () => {
    await renderInbox();

    await act(async () => {
      host?.querySelector<HTMLElement>('[data-request-section="active"] article')?.click();
    });

    expect(host?.querySelector("dialog")?.textContent).toContain("5551234567");
    expect(host?.querySelector("dialog")?.textContent).toContain("Extensión");
    expect(host?.querySelector("dialog")?.textContent).toContain("Directora");
  });

  it("requires a concrete correction note before sending it to the requester", async () => {
    mocks.decideExternalRequestLineAction.mockResolvedValue({ ok: true });
    await renderInbox();

    await act(async () => {
      host?.querySelector<HTMLElement>('[data-request-section="active"] article')?.click();
    });
    await act(async () => {
      [...(host?.querySelectorAll("button") ?? [])].find(button => button.textContent === "Solicitar corrección")?.click();
    });

    expect(host?.textContent).toContain("¿Qué debe corregirse?");
    expect([...((host?.querySelectorAll("button") ?? []))].find(button => button.textContent === "Enviar corrección")?.disabled).toBe(true);

    const note = host?.querySelector<HTMLTextAreaElement>('textarea[aria-label="Motivo de la corrección"]');
    await act(async () => {
      if (note) {
        const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
        setValue?.call(note, "Corrige el correo empresarial.");
        note.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await act(async () => {
      [...(host?.querySelectorAll("button") ?? [])].find(button => button.textContent === "Enviar corrección")?.click();
    });

    expect(mocks.decideExternalRequestLineAction).toHaveBeenCalledWith(
      "line-1",
      "request_correction",
      "Corrige el correo empresarial.",
    );
  });
});
