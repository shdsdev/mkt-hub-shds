// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExternalSignatureRequestForm } from "./request-form";
import type { ExternalRequestFormData } from "@/modules/signatures";

const mocks = vi.hoisted(() => ({ requestExternalConfirmationAction: vi.fn() }));
vi.mock("../actions", () => mocks);

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  vi.clearAllMocks();
});

const data = {
  organizationId: "org",
  companies: [{ id: "company", code: "SM", name: "Shades de México" }],
  settings: {
    organizationId: "org",
    enabled: true,
    verificationRequired: true,
    authorizedDomainsOnly: true,
    trackingEnabled: true,
    adminEmailNotifications: true,
    requesterEmailNotifications: true,
    collaboratorEmailNotifications: true,
    authorizedDomains: ["empresa.com"],
    availableProducts: ["signature", "profile"] as ("signature" | "profile")[],
    defaultDeliveryDestination: "requester" as const,
  },
} satisfies ExternalRequestFormData;

async function renderForm() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(<ExternalSignatureRequestForm token="form-token" data={data} />));
  const inputs = host.querySelectorAll("input");
  await act(async () => {
    (inputs[0] as HTMLInputElement).value = "Javier";
    inputs[0].dispatchEvent(new Event("input", { bubbles: true }));
    (inputs[1] as HTMLInputElement).value = "Enriquez";
    inputs[1].dispatchEvent(new Event("input", { bubbles: true }));
    (inputs[3] as HTMLInputElement).value = "marketing@empresa.com";
    inputs[3].dispatchEvent(new Event("input", { bubbles: true }));
    (inputs[4] as HTMLInputElement).value = "Nutricionista";
    inputs[4].dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("external signature request form", () => {
  it("opens an error dialog when the confirmation link cannot be sent", async () => {
    mocks.requestExternalConfirmationAction.mockResolvedValue({ ok: false, error: "El correo no pertenece a un dominio autorizado." });
    await renderForm();

    await act(async () => {
      host?.querySelector("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(host?.querySelector("dialog[open]")?.textContent).toContain("No pudimos enviar el enlace");
    expect(host?.querySelector("dialog[open]")?.textContent).toContain("dominio autorizado");
    expect(host?.querySelector("dialog[open]")?.className).toContain("fixed");
    expect(host?.querySelector("dialog[open]")?.className).toContain("m-auto");
  });

  it("opens a success dialog with the destination email", async () => {
    mocks.requestExternalConfirmationAction.mockResolvedValue({ ok: true, requestId: "request-id" });
    await renderForm();

    await act(async () => {
      host?.querySelector("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(host?.querySelector("dialog[open]")?.textContent).toContain("Solicitud preparada");
    expect(host?.querySelector("dialog[open]")?.textContent).toContain("Enviamos el enlace de confirmación");
  });

  it("uses configured domain controls and the existing checkbox visual", async () => {
    await act(async () => {
      host = document.createElement("div");
      document.body.append(host);
      root = createRoot(host);
      root?.render(<ExternalSignatureRequestForm token="form-token" data={data} />);
    });

    expect(host?.querySelector("select")).toBeNull();
    expect(host?.querySelector('label.check.ck-10 input[type="checkbox"]')).not.toBeNull();
    expect(host?.textContent).toContain("empresa.com");
    expect(host?.querySelector('[aria-label="Empresa"]')?.textContent).toContain("Shades de México");
    expect(host?.querySelector('[aria-label="Dominios sugeridos"]')).toBeNull();
    expect(host?.textContent).not.toContain("Correo completo:");
  });

  it("captures the collaborator name in the same fields as the internal directory", async () => {
    await act(async () => {
      host = document.createElement("div");
      document.body.append(host);
      root = createRoot(host);
      root?.render(<ExternalSignatureRequestForm token="form-token" data={data} />);
    });

    expect(host?.textContent).toContain("Nombre(s)");
    expect(host?.textContent).toContain("Apellido paterno");
    expect(host?.textContent).toContain("Apellido materno");
    expect(host?.textContent).not.toContain("Nombre completo");
  });
});
