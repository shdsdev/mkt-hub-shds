// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CatalogEntry, Collaborator, CollaboratorGenerationHistory, Company } from "@/modules/signatures";
import { CollaboratorsScreen } from "./collaborators-screen";
const actions = vi.hoisted(() => ({ saveCollaboratorAction: vi.fn(), createCatalogAction: vi.fn(), inspectImportAction: vi.fn(), previewImportAction: vi.fn(), commitImportAction: vi.fn() }));
vi.mock("../actions", () => actions);
let root: Root, host: HTMLDivElement;
afterEach(async () => { if (root) await act(async () => root.unmount()); host?.remove(); });
const data = { collaborators: [], companies: [{ id: "co", code: "CO", name: "Company", active: true }], catalogs: [] };
async function render(collaborators: Collaborator[] = [], companies: Company[] = data.companies, catalogs: CatalogEntry[] = data.catalogs, generationHistory: CollaboratorGenerationHistory[] = []) {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root.render(<CollaboratorsScreen initialData={{ ...data, collaborators, companies, catalogs, generationHistory }} />));
}
describe("collaborator screen", () => {
  it("shows the requests section immediately after collaborators", async () => {
    await render();
    const navigation = host.querySelector<HTMLElement>('nav[aria-label="Secciones del generador"]')!;
    expect([...navigation.children].map(child => child.textContent)).toEqual([
      "Colaboradores",
      "Solicitudes",
      "Plantillas",
      "Generaciones",
      "Historial",
      "Configuración",
    ]);
    expect(navigation.querySelector('a[href="/utilities/signatures/requests"]')?.textContent).toBe("Solicitudes");
  });

  it("shows honest empty state and only collaborators enabled", async () => {
    await render();
    expect(host.textContent).toContain("No hay colaboradores");
    expect(host.textContent).toContain("No se generan archivos ni se envían correos");
    expect(host.querySelector("select")).toBeNull();
  });
  it("opens a labeled form with keyboard-reachable animated company checkboxes", async () => {
    await render();
    const button = [...host.querySelectorAll("button")].find(b => b.textContent?.includes("Nuevo colaborador"))!;
    await act(async () => button.click());
    const input = host.querySelector<HTMLInputElement>('input[name="employeeNumber"]');
    expect(input?.type).toBe("text");
    expect(host.querySelector('label[for="collaborator-given-name"]')).not.toBeNull();
    const checkbox = host.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(checkbox.tabIndex).toBe(0); expect(checkbox.closest(".ck-10")).not.toBeNull();
    await act(async () => checkbox.click());
    expect(checkbox.checked).toBe(true);
    expect(host.querySelector("form")?.checkValidity()).toBe(false);
    expect(host.querySelector("select")).toBeNull();
    expect(host.textContent).not.toContain("Agregar un puesto o área al catálogo");
  });
  it("keeps values on save failure and moves focus to an actionable error", async () => {
    actions.saveCollaboratorAction.mockResolvedValueOnce({ ok: false, error: "El número de empleado ya existe." });
    await render();
    await act(async () => [...host.querySelectorAll("button")].find(b => b.textContent?.includes("Nuevo colaborador"))!.click());
    host.querySelector<HTMLInputElement>('input[name="givenName"]')!.value = "José";
    host.querySelector<HTMLInputElement>('input[name="paternalSurname"]')!.value = "Reyes";
    host.querySelector<HTMLInputElement>('input[name="email"]')!.value = "jose@example.invalid";
    host.querySelector<HTMLInputElement>('input[name="employeeNumber"]')!.value = "00012";
    await act(async () => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("ya existe");
    expect(document.activeElement).toBe(host.querySelector('[role="alert"]'));
    expect(host.querySelector<HTMLInputElement>('input[name="employeeNumber"]')!.value).toBe("00012");
    expect(actions.saveCollaboratorAction).toHaveBeenCalledWith(undefined, expect.objectContaining({ employeeNumber: "00012", companies: [{ companyId: "co", active: true }] }));
  });
  it("paginates without removing company activity text or exposing a native select", async () => {
    const people = Array.from({ length: 21 }, (_, i) => ({ id: String(i), employeeNumber: String(i).padStart(5, "0"), fullName: `Person ${i}`, email: `p${i}@example.invalid`, phone: null, positionId: null, departmentId: null, revision: 1, companies: [{ companyId: "co", active: i !== 20 }] }));
    await render(people);
    expect(host.querySelectorAll("tbody tr")).toHaveLength(20);
    await act(async () => [...host.querySelectorAll("button")].find(b => b.textContent === "Siguiente")!.click());
    expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(host.querySelector("tbody")?.textContent).toContain("Company · Inactivo");
    expect(host.querySelector("table")?.parentElement?.className).toContain("overflow-x-auto");
    expect(host.querySelector("select")).toBeNull();
  });
  it("opens file review without committing or generating anything", async () => {
    await render();
    await act(async () => [...host.querySelectorAll("button")].find(b => b.textContent?.includes("Importar CSV"))!.click());
    expect(host.querySelector('input[type="file"]')?.getAttribute("accept")).toBe(".csv,.xlsx");
    expect(host.textContent).toContain("Selecciona y asigna columnas");
    expect(host.textContent).not.toContain("Confirmar y guardar importación");
    expect(actions.commitImportAction).not.toHaveBeenCalled();
  });
  it("uses company colors on badges while retaining active and inactive text", async () => {
    const people = [true, false].map((active, index) => ({
      id: String(index), employeeNumber: String(index), fullName: `Person ${index}`,
      email: `p${index}@example.invalid`, phone: null, positionId: null, departmentId: null,
      revision: 1, companies: [{ companyId: "co", active }],
    }));
    await render(people, [{ ...data.companies[0], color: "#FFFFFF" }]);
    const badges = [...host.querySelectorAll<HTMLElement>('tbody [data-company-id="co"]')];
    expect(badges).toHaveLength(2);
    expect(badges.map(badge => badge.textContent)).toEqual(["Company · Activo", "Company · Inactivo"]);
    expect(badges[0].style.backgroundColor).toBe("rgb(255, 255, 255)");
    expect(badges[0].style.color).toBe("rgb(0, 0, 0)");
  });
  it("does not associate a new person with companies that were never selected", async () => {
    actions.saveCollaboratorAction.mockResolvedValueOnce({ ok: false, error: "Test boundary" });
    await render([], [...data.companies, { id: "other", code: "OTHER", name: "Other", active: true }]);
    await act(async () => [...host.querySelectorAll("button")].find(b => b.textContent?.includes("Nuevo colaborador"))!.click());
    host.querySelector<HTMLInputElement>('input[name="givenName"]')!.value = "QA";
    host.querySelector<HTMLInputElement>('input[name="paternalSurname"]')!.value = "Person";
    host.querySelector<HTMLInputElement>('input[name="email"]')!.value = "qa@example.invalid";
    await act(async () => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(actions.saveCollaboratorAction).toHaveBeenLastCalledWith(undefined, expect.objectContaining({
      companies: [{ companyId: "co", active: true }],
    }));
  });
  it("refreshes controlled collaborator values when switching from new to edit", async () => {
    const person = {
      id: "person",
      employeeNumber: "00012",
      fullName: "Ana López García",
      givenName: "Ana",
      paternalSurname: "López",
      maternalSurname: "García",
      email: "ana@example.invalid",
      phone: "555",
      positionId: null,
      departmentId: null,
      revision: 1,
      companies: [{ companyId: "co", active: true }],
    } satisfies Collaborator;
    await render([person]);
    await act(async () => [...host.querySelectorAll("button")].find(b => b.textContent?.includes("Nuevo colaborador"))!.click());
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Cerrar formulario"]')!.click());
    const row = host.querySelector<HTMLTableRowElement>("tbody tr")!;
    expect(row.querySelector('button[aria-label^="Editar"]')).toBeNull();
    await act(async () => row.click());
    expect(host.querySelector<HTMLInputElement>('input[name="givenName"]')?.value).toBe("Ana");
    expect(host.querySelector<HTMLInputElement>('input[name="paternalSurname"]')?.value).toBe("López");
  });
  it("separates position and area and opens the modal from the focused row", async () => {
    const person = {
      id: "person",
      employeeNumber: "00012",
      fullName: "Ana López García",
      givenName: "Ana",
      paternalSurname: "López",
      maternalSurname: "García",
      email: "ana@example.invalid",
      phone: null,
      positionId: "position",
      departmentId: "department",
      revision: 1,
      companies: [{ companyId: "co", active: true }],
    } satisfies Collaborator;
    await render([person], data.companies, [
      { id: "position", kind: "position", name: "Directora", active: true },
      { id: "department", kind: "department", name: "Ventas", active: true },
    ]);
    const row = host.querySelector<HTMLTableRowElement>("tbody tr")!;
    expect(host.querySelector("thead")?.textContent).toContain("Puesto");
    expect(host.querySelector("thead")?.textContent).toContain("Área");
    expect(host.querySelector("thead")?.textContent).toContain("Nombre");
    expect(host.querySelector("thead")?.textContent).toContain("Correo");
    expect(row.textContent).toContain("Directora");
    expect(row.textContent).toContain("Ventas");
    expect(row.getAttribute("role")).toBe("button");
    expect(row.getAttribute("tabindex")).toBe("0");
    await act(async () => row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(host.querySelector("dialog")?.open).toBe(true);
  });

  it("shows generation history for the collaborator inside the edit dialog", async () => {
    const person = {
      id: "person",
      employeeNumber: "00012",
      fullName: "Ana López García",
      givenName: "Ana",
      paternalSurname: "López",
      maternalSurname: "García",
      email: "ana@example.invalid",
      phone: null,
      positionId: null,
      departmentId: null,
      revision: 1,
      companies: [{ companyId: "co", active: true }],
    } satisfies Collaborator;
    await render([person], data.companies, data.catalogs, [{
      collaboratorId: "person",
      jobId: "job-1",
      itemId: "item-1",
      companyName: "Company",
      type: "signature",
      generationStatus: "completed",
      deliveryMode: "manual",
      createdAt: new Date("2026-12-01T15:00:00.000Z"),
      completedAt: new Date("2026-12-01T15:01:00.000Z"),
      lastError: null,
    }]);
    await act(async () => host.querySelector<HTMLTableRowElement>("tbody tr")?.click());
    expect(host.textContent).toContain("Historial de generaciones");
    expect(host.textContent).toContain("Company · Firma · Completado");
    expect(host.querySelector('a[href="/utilities/signatures/history/job-1"]')).toBeTruthy();
  });
});
