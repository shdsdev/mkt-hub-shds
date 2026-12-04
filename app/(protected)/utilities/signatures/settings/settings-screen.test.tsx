// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SettingsScreen } from "./settings-screen";
import { createCompanySettingsAction, updateSignatureSettingsAction } from "./actions";

vi.mock("./actions", () => ({
  createCatalogSettingsAction: vi.fn(),
  createCompanySettingsAction: vi.fn(),
  deleteCatalogSettingsAction: vi.fn(),
  deleteCompanySettingsAction: vi.fn(),
  updateSignatureSettingsAction: vi.fn(),
  updateExternalRequestSettingsAction: vi.fn(),
  createExternalRequestLinkAction: vi.fn(),
  updateCompanyColorSettingsAction: vi.fn(),
}));

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("signature settings screen", () => {
  it("labels automatic delivery as an email delivery mode, not a local simulation", async () => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);

    await act(async () => root?.render(<SettingsScreen data={{
      settings: { organizationId: "org", defaultDeliveryMode: "automatic", defaultChannel: "email", maxBatchSize: 300 },
      companies: [],
      catalogs: [],
    }} />));

    const deliverySelect = host.querySelector('[aria-label="Modo de entrega"]');
    expect(deliverySelect?.textContent).toContain("Automática por correo");
    expect(host.textContent).not.toContain("Automática local");
  });

  it("refreshes persisted defaults without changing uncontrolled Select defaults or keeping stale form values", async () => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const data = {
      settings: { organizationId: "org", defaultDeliveryMode: "manual" as const, defaultChannel: "email" as const, maxBatchSize: 300 },
      externalRequestSettings: {
        organizationId: "org",
        enabled: true,
        verificationRequired: true,
        authorizedDomainsOnly: true,
        trackingEnabled: true,
        adminEmailNotifications: true,
        requesterEmailNotifications: true,
        collaboratorEmailNotifications: true,
        authorizedDomains: [],
        availableProducts: ["signature", "profile"] as ("signature" | "profile")[],
        defaultDeliveryDestination: "requester" as const,
      },
      companies: [], catalogs: [],
    };
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    await act(async () => root?.render(<SettingsScreen data={data} />));
    await act(async () => root?.render(<SettingsScreen data={{
      ...data,
      settings: { ...data.settings, defaultChannel: "whatsapp", maxBatchSize: 150 },
    }} />));
    expect(error.mock.calls.flat().map(String).join("\n")).not.toContain("uncontrolled Select");
    const form = host.querySelector('input[name="maxBatchSize"]')!.closest("form")!;
    expect(new FormData(form).get("defaultChannel")).toBe("whatsapp");
    expect(host.querySelector('[aria-label="Canal predeterminado"]')?.textContent).toContain("WhatsApp");
    expect(new FormData(form).get("maxBatchSize")).toBe("150");
    await act(async () => root?.render(<SettingsScreen data={{
      ...data,
      settings: { ...data.settings, defaultDeliveryMode: "automatic" },
    }} />));
    expect(error.mock.calls.flat().map(String).join("\n")).not.toContain("uncontrolled Select");
    expect(new FormData(form).get("defaultDeliveryMode")).toBe("automatic");
    expect(new FormData(form).get("defaultChannel")).toBe("email");
  });

  it("keeps the external delivery destination controlled across refreshed settings", async () => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const base = {
      settings: { organizationId: "org", defaultDeliveryMode: "manual" as const, defaultChannel: "email" as const, maxBatchSize: 300 },
      companies: [], catalogs: [],
    };
    const external = {
      organizationId: "org",
      enabled: true,
      verificationRequired: true,
      authorizedDomainsOnly: true,
      trackingEnabled: true,
      adminEmailNotifications: true,
      requesterEmailNotifications: true,
      collaboratorEmailNotifications: true,
      authorizedDomains: [],
      availableProducts: ["signature", "profile"] as ("signature" | "profile")[],
      defaultDeliveryDestination: "requester" as const,
    };
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    await act(async () => root?.render(<SettingsScreen data={{ ...base, externalRequestSettings: external }} />));
    await act(async () => root?.render(<SettingsScreen data={{
      ...base,
      externalRequestSettings: { ...external, defaultDeliveryDestination: "both" },
    }} />));
    expect(error.mock.calls.flat().map(String).join("\n")).not.toContain("uncontrolled Select");
    const form = [...host.querySelectorAll("form")].find(candidate => candidate.querySelector('[name="defaultDeliveryDestination"]'))!;
    expect(new FormData(form).get("defaultDeliveryDestination")).toBe("both");
  });

  it("preserves unsaved defaults through an unrelated directory refresh and retains them on save failure", async () => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    const data = {
      settings: { organizationId: "org", defaultDeliveryMode: "manual" as const, defaultChannel: "email" as const, maxBatchSize: 300 },
      companies: [], catalogs: [],
    };
    vi.mocked(updateSignatureSettingsAction).mockResolvedValue({ error: "No se pudo guardar." });
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    await act(async () => root?.render(<SettingsScreen data={data} />));
    await act(async () => {
      const input = host!.querySelector<HTMLInputElement>('input[name="maxBatchSize"]')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "175");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => root?.render(<SettingsScreen data={{ ...data, settings: { ...data.settings }, catalogs: [{ id: "new", kind: "position", name: "Nuevo puesto", active: true }] }} />));
    const form = host.querySelector('input[name="maxBatchSize"]')!.closest("form")!;
    expect(new FormData(form).get("maxBatchSize")).toBe("175");
    await act(async () => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(host.textContent).toContain("No se pudo guardar");
    expect(new FormData(form).get("maxBatchSize")).toBe("175");
    expect(updateSignatureSettingsAction).toHaveBeenCalledWith(expect.anything(), expect.any(FormData));
    expect(vi.mocked(updateSignatureSettingsAction).mock.calls[0][1].get("maxBatchSize")).toBe("175");
  });

  it("collapses position and department catalogs into native disclosure sections", async () => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);

    await act(async () => root?.render(
      <SettingsScreen
        data={{
          settings: {
            organizationId: "org",
            defaultDeliveryMode: "manual",
            defaultChannel: "email",
            maxBatchSize: 300,
          },
          companies: [],
          catalogs: [
            { id: "position", kind: "position", name: "Directora", active: true },
            { id: "department", kind: "department", name: "Ventas", active: true },
          ],
        }}
      />,
    ));

    const sections = [...host.querySelectorAll("details")];
    expect(sections).toHaveLength(2);
    expect(sections.map(section => section.querySelector("summary span")?.textContent)).toEqual(["Puestos", "Áreas"]);
  });

  it("creates a company with its selected color and displays the saved badge", async () => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    vi.mocked(createCompanySettingsAction).mockImplementation(async (_state, form) => ({
      ok: true,
      company: { id: "new", code: String(form.get("code")), name: String(form.get("name")), active: true, color: String(form.get("color")) },
    }));
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    await act(async () => root?.render(<SettingsScreen data={{
      settings: { organizationId: "org", defaultDeliveryMode: "manual", defaultChannel: "email", maxBatchSize: 300 },
      companies: [], catalogs: [],
    }} />));
    const form = host.querySelector("form")!;
    form.querySelector<HTMLInputElement>('input[name="code"]')!.value = "COLOR";
    await act(async () => {
      const name = form.querySelector<HTMLInputElement>('input[name="name"]')!;
      const color = form.querySelector<HTMLInputElement>('input[type="color"]')!;
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(name, "Color Company");
      name.dispatchEvent(new Event("input", { bubbles: true }));
      set.call(color, "#008080");
      color.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    const badge = host.querySelector<HTMLElement>('[data-company-id="new"]');
    expect(badge?.textContent).toBe("Color Company");
    expect(badge?.style.backgroundColor).toBe("rgb(0, 128, 128)");
  });
});
