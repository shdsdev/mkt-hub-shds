// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { TemplatesScreen } from "./templates-screen";
import { deletePublishedTemplateAction, getBackgroundSizeAction, previewTemplateAction, publishTemplateAction, saveTemplateDraftAction, updatePublishedTemplateAction } from "./actions";
import type { TemplateEditorData } from "@/modules/signatures";
import { uploadSignatureAssetAction } from "./asset-actions";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("./actions", async () => ({
  saveTemplateDraftAction: vi.fn(),
  previewTemplateAction: vi.fn(),
  publishTemplateAction: vi.fn(),
  deletePublishedTemplateAction: vi.fn(),
  updatePublishedTemplateAction: vi.fn(),
  getBackgroundSizeAction: vi.fn(),
}));
vi.mock("./asset-actions", () => ({ uploadSignatureAssetAction: vi.fn(), deleteSignatureAssetAction: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

let root: Root | undefined;
let host: HTMLDivElement | undefined;
beforeEach(() => { vi.mocked(getBackgroundSizeAction).mockResolvedValue({ ok: true, data: { width: 400, height: 100 } }); });
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  vi.clearAllMocks();
});

describe("template editor", () => {
  it("hides mismatched backgrounds and blocks saving after changing output size", async () => {
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    await act(async () => root?.render(<TemplatesScreen initialData={{
      companies: [{ id: "company", code: "CO", name: "Company", active: true }],
      collaborators: [{ id: "person", employeeNumber: "1", fullName: "Ana", email: "ana@example.com", phone: null, position: null, department: null }],
      assets: [{ id: "background", kind: "background", filename: "background.png", mime: "image/png" }, { id: "font", kind: "font", filename: "font.ttf", mime: "font/ttf" }],
    }} />));
    expect(host.querySelector('[aria-label="Producto"]')?.textContent).not.toContain("400");
    const canvas = host.querySelector<HTMLElement>('[aria-label="Editor visual de la escena"]')!;
    expect(canvas.style.backgroundImage).toContain("/api/utilities/signatures/assets/background");
    await act(async () => [...host!.querySelectorAll("button")].find(button => button.textContent === "600 × 150")!.click());
    expect(host.textContent).toContain("El fondo mide 400 × 100");
    expect(canvas.style.backgroundImage).toBe("");
    await act(async () => [...host!.querySelectorAll("button")].find(button => button.textContent === "Guardar borrador")!.click());
    expect(saveTemplateDraftAction).not.toHaveBeenCalled();
  });
  it("renders labeled company, product, scene and publication controls", async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<TemplatesScreen initialData={{
      companies: [{ id: "33333333-3333-4333-8333-333333333333", code: "SHADES", name: "Shades de México", active: true }],
      collaborators: [],
      assets: [
        { id: "22222222-2222-4222-8222-222222222222", kind: "background", filename: "fondo.png", mime: "image/png" },
        { id: "11111111-1111-4111-8111-111111111111", kind: "font", filename: "corporativa.ttf", mime: "font/ttf" },
      ],
      templates: [{
        id: "99999999-9999-4999-8999-999999999999",
        companyId: "33333333-3333-4333-8333-333333333333",
        type: "signature",
        name: "Firma publicada",
        version: 3,
        status: "published",
        scene: {
          width: 400,
          height: 100,
          backgroundAssetId: "22222222-2222-4222-8222-222222222222",
          fields: [{
            id: "full-name",
            key: "fullName",
            required: true,
            x: 24,
            y: 24,
            width: 300,
            height: 28,
            fontAssetId: "11111111-1111-4111-8111-111111111111",
            fontSize: 18,
            color: "#FFFFFF",
            align: "left",
          }],
        },
      }],
    }} />));
    expect(host?.querySelectorAll('input[type="number"]').length).toBe(3);
    expect(host.querySelector("h1")?.textContent).toBe("Plantillas");
    expect(host.querySelector('[aria-label="Empresa"]')).toBeTruthy();
    expect(host.querySelector('[aria-label="Producto"]')).toBeTruthy();
    expect(host.textContent).toContain("Guardar borrador");
    expect(host.textContent).toContain("Publicar");
    expect(host.querySelector('[aria-label="Plantillas guardadas"]')).toBeTruthy();
    expect(host.querySelector('[aria-label="Plantilla existente"]')).toBeNull();
    expect(host.textContent).toContain("Firma publicada · v3 · Publicada");
    const editor = host.querySelector('section[aria-label="Constructor de la plantilla"]');
    const settings = host.querySelector('section[aria-label="Configuración de la plantilla"]');
    expect(editor).toBeTruthy();
    expect(settings).toBeTruthy();
    expect(editor?.parentElement).toBe(settings?.parentElement);
    expect(editor!.compareDocumentPosition(settings!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(editor?.querySelector('[aria-label="Editor visual de la escena"]')).toBeTruthy();
    expect(settings?.querySelector('[aria-label="Editor visual de la escena"]')).toBeNull();
    expect(settings?.querySelector('[aria-label="Empresa"]')).toBeTruthy();
    expect(settings?.querySelector("aside")?.textContent).toContain("Guardar borrador");
  });

  it("enables server preview after saving a valid draft", async () => {
    vi.mocked(saveTemplateDraftAction).mockResolvedValue({
      ok: true,
      data: { id: "44444444-4444-4444-8444-444444444444" } as never,
    });
    vi.mocked(previewTemplateAction).mockResolvedValue({
      ok: true,
      data: { png: "cG5n", width: 400, height: 100 },
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<TemplatesScreen initialData={{
      companies: [{ id: "33333333-3333-4333-8333-333333333333", code: "SHADES", name: "Shades de México", active: true }],
      collaborators: [{
        id: "55555555-5555-4555-8555-555555555555",
        fullName: "Ada Lovelace",
        employeeNumber: "001",
        email: "ada@example.com",
        phone: "555-0100",
        position: "Directora",
        department: "Tecnología",
      }],
      assets: [
        { id: "22222222-2222-4222-8222-222222222222", kind: "background", filename: "fondo.png", mime: "image/png" },
        { id: "11111111-1111-4111-8111-111111111111", kind: "font", filename: "corporativa.ttf", mime: "font/ttf" },
      ],
    }} />));
    const saveButton = [...host.querySelectorAll("button")].find(button => button.textContent === "Guardar borrador");
    await act(async () => saveButton?.click());
    const previewButton = [...host.querySelectorAll("button")].find(button => button.textContent === "Previsualizar");
    expect(previewButton?.hasAttribute("disabled")).toBe(false);
    await act(async () => previewButton?.click());
    expect(host.querySelector('img[alt="Vista previa final de la plantilla"]')).toBeTruthy();
    expect(host.querySelector('img[alt="Vista previa final de la plantilla"]')?.className.split(/\s+/)).toContain("w-full");
    expect(host.textContent).toContain("Vista previa generada con datos reales del directorio.");
    expect(host.querySelector('section[aria-label="Constructor de la plantilla"] img[alt="Vista previa final de la plantilla"]')).toBeTruthy();
  });

  it("saves the current draft automatically when preview is requested first", async () => {
    vi.mocked(saveTemplateDraftAction).mockResolvedValue({
      ok: true,
      data: { id: "44444444-4444-4444-8444-444444444444" } as never,
    });
    vi.mocked(previewTemplateAction).mockResolvedValue({
      ok: true,
      data: { png: "cG5n", width: 400, height: 100 },
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<TemplatesScreen initialData={{
      companies: [{ id: "33333333-3333-4333-8333-333333333333", code: "SHADES", name: "Shades de México", active: true }],
      collaborators: [{
        id: "55555555-5555-4555-8555-555555555555",
        fullName: "Ada Lovelace",
        employeeNumber: "001",
        email: "ada@example.com",
        phone: "555-0100",
        position: "Directora",
        department: "Tecnología",
      }],
      assets: [
        { id: "22222222-2222-4222-8222-222222222222", kind: "background", filename: "fondo.png", mime: "image/png" },
        { id: "11111111-1111-4111-8111-111111111111", kind: "font", filename: "corporativa.ttf", mime: "font/ttf" },
      ],
    }} />));
    const previewButton = [...host.querySelectorAll("button")].find(button => button.textContent === "Previsualizar");
    expect(previewButton?.hasAttribute("disabled")).toBe(false);
    await act(async () => previewButton?.click());
    expect(saveTemplateDraftAction).toHaveBeenCalledOnce();
    expect(previewTemplateAction).toHaveBeenCalledWith("44444444-4444-4444-8444-444444444444", "55555555-5555-4555-8555-555555555555");
    expect(host.querySelector('img[alt="Vista previa final de la plantilla"]')).toBeTruthy();
  });

  it.each(["draft", "published"])("publishes the current visible name from a %s and preserves the previous publication name", async initialSelection => {
    const scene = {
      width: 400, height: 100, backgroundAssetId: "22222222-2222-4222-8222-222222222222",
      fields: [],
    };
    const initialData: TemplateEditorData = {
      companies: [{ id: "33333333-3333-4333-8333-333333333333", code: "SHADES", name: "Shades", active: true }],
      collaborators: [{ id: "person", fullName: "Ana", employeeNumber: "1", email: "ana@example.com", phone: null, position: null, department: null }],
      assets: [
        { id: scene.backgroundAssetId, kind: "background", filename: "fondo.png", mime: "image/png" },
        { id: "font", kind: "font", filename: "fuente.ttf", mime: "font/ttf" },
      ],
      templates: [
        { id: "published", companyId: "33333333-3333-4333-8333-333333333333", type: "signature", name: "Firma noviembre", version: 17, status: "published", scene },
        { id: "draft", companyId: "33333333-3333-4333-8333-333333333333", type: "signature", name: "Firma diciembre", version: 14, status: "draft", scene },
      ],
    };
    const saved = {
      id: "draft", companyId: initialData.companies[0].id, type: "signature" as const,
      name: "Firma navideña", scene, status: "draft" as const, version: 14, createdAt: new Date(),
    };
    if (initialSelection === "published") initialData.templates = initialData.templates?.filter(template => template.status === "published");
    vi.mocked(saveTemplateDraftAction).mockResolvedValue({ ok: true, data: saved });
    vi.mocked(publishTemplateAction).mockImplementation(async () => ({
      ok: true, data: { ...saved, id: "new-publication", status: "published", version: 18, publishedAt: new Date(), sha256: "hash" },
    }));
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<TemplatesScreen initialData={initialData} />));
    const input = host.querySelector<HTMLInputElement>('#template-name');
    expect(input?.value).toBe(initialSelection === "draft" ? "Firma diciembre" : "Firma noviembre");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Firma navideña");
      input!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => [...host!.querySelectorAll("button")].find(button => button.textContent === "Publicar")?.click());
    expect(saveTemplateDraftAction).toHaveBeenCalledWith(expect.objectContaining({ name: "Firma navideña" }));
    expect(publishTemplateAction).toHaveBeenCalledWith("draft");
    const list = host.querySelector('[aria-label="Plantillas guardadas"]');
    expect(list?.textContent).toContain("Firma navideña");
    expect(list?.textContent).toContain("Firma noviembre");
    expect(list?.querySelector('[aria-pressed="true"]')?.textContent).toContain("Firma navideña");
    expect(host.textContent).toContain('Se publicará como');
  });

  it("updates the selected field text color and persists it in the draft", async () => {
    vi.mocked(saveTemplateDraftAction).mockResolvedValue({ ok: true, data: { id: "draft-color", version: 1 } as never });
    const scene = {
      width: 400,
      height: 100,
      backgroundAssetId: "22222222-2222-4222-8222-222222222222",
      fields: [{
        id: "full-name",
        key: "fullName" as const,
        required: true,
        x: 24,
        y: 24,
        width: 300,
        height: 28,
        fontAssetId: "11111111-1111-4111-8111-111111111111",
        fontSize: 18,
        color: "#FFFFFF",
        align: "left" as const,
      }],
    };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<TemplatesScreen initialData={{
      companies: [{ id: "33333333-3333-4333-8333-333333333333", code: "SHADES", name: "Shades", active: true }],
      collaborators: [{ id: "person", fullName: "Ana", employeeNumber: "1", email: "ana@example.com", phone: null, position: null, department: null }],
      assets: [
        { id: scene.backgroundAssetId, kind: "background", filename: "fondo.png", mime: "image/png" },
        { id: "11111111-1111-4111-8111-111111111111", kind: "font", filename: "fuente.ttf", mime: "font/ttf" },
      ],
      templates: [{
        id: "draft-color", companyId: "33333333-3333-4333-8333-333333333333", type: "signature",
        name: "Plantilla", version: 1, status: "draft", scene,
      }],
    }} />));

    const color = host.querySelector<HTMLInputElement>('[aria-label="Color del texto"]');
    expect(color).toBeTruthy();
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(color, "#E65313");
      color!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.querySelector<HTMLElement>('[aria-label^="Campo de Nombre completo"]')?.style.color)
      .toBe("rgb(230, 83, 19)");

    await act(async () => [...host!.querySelectorAll("button")].find(button => button.textContent === "Guardar borrador")!.click());
    expect(saveTemplateDraftAction).toHaveBeenCalledWith(expect.objectContaining({
      scene: expect.objectContaining({
        fields: expect.arrayContaining([expect.objectContaining({ color: "#E65313" })]),
      }),
    }));
  });

  it("enters published edit mode and updates the same publication", async () => {
    const scene = {
      width: 400, height: 100, backgroundAssetId: "22222222-2222-4222-8222-222222222222",
      fields: [{
        id: "full-name", key: "fullName" as const, required: true, x: 24, y: 24, width: 300, height: 28,
        fontAssetId: "11111111-1111-4111-8111-111111111111", fontSize: 18, color: "#FFFFFF", align: "left" as const,
      }],
    };
    vi.mocked(updatePublishedTemplateAction).mockResolvedValue({
      ok: true,
      data: {
        id: "88888888-8888-4888-8888-888888888888",
        companyId: "33333333-3333-4333-8333-333333333333",
        type: "signature",
        name: "Publicación actualizada",
        scene,
        status: "published",
        version: 3,
        publishedAt: new Date(),
        sha256: "hash",
        createdAt: new Date(),
      },
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<TemplatesScreen initialData={{
      companies: [{ id: "33333333-3333-4333-8333-333333333333", code: "SHADES", name: "Shades", active: true }],
      collaborators: [{ id: "person", fullName: "Ana", employeeNumber: "1", email: "ana@example.com", phone: null, position: null, department: null }],
      assets: [
        { id: scene.backgroundAssetId, kind: "background", filename: "fondo.png", mime: "image/png" },
        { id: "11111111-1111-4111-8111-111111111111", kind: "font", filename: "fuente.ttf", mime: "font/ttf" },
      ],
      templates: [{
        id: "88888888-8888-4888-8888-888888888888",
        companyId: "33333333-3333-4333-8333-333333333333",
        type: "signature",
        name: "Firma publicada",
        version: 3,
        status: "published",
        scene,
      }],
    }} />));

    await act(async () => [...host!.querySelectorAll("button")].find(button => button.textContent === "Editar")!.click());
    expect([...host!.querySelectorAll("button")].some(button => button.textContent === "Actualizar publicación")).toBe(true);
    expect([...host!.querySelectorAll("button")].some(button => button.textContent === "Guardar borrador")).toBe(false);

    const name = host.querySelector<HTMLInputElement>("#template-name")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "Publicación actualizada");
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => [...host!.querySelectorAll("button")].find(button => button.textContent === "Actualizar publicación")!.click());

    expect(updatePublishedTemplateAction).toHaveBeenCalledWith(
      "88888888-8888-4888-8888-888888888888",
      expect.objectContaining({ name: "Publicación actualizada" }),
    );
    expect(host.textContent).toContain("Publicación actualizada. Los archivos ya generados se conservan.");
    expect(host.querySelector('[aria-label="Plantillas guardadas"]')?.textContent).toContain("Publicación actualizada · v3");
  });

  it("cancels published editing and restores the saved scene", async () => {
    const scene = {
      width: 400, height: 100, backgroundAssetId: "22222222-2222-4222-8222-222222222222",
      fields: [{
        id: "full-name", key: "fullName" as const, required: true, x: 24, y: 24, width: 300, height: 28,
        fontAssetId: "11111111-1111-4111-8111-111111111111", fontSize: 18, color: "#FFFFFF", align: "left" as const,
      }],
    };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<TemplatesScreen initialData={{
      companies: [{ id: "33333333-3333-4333-8333-333333333333", code: "SHADES", name: "Shades", active: true }],
      collaborators: [{ id: "person", fullName: "Ana", employeeNumber: "1", email: "ana@example.com", phone: null, position: null, department: null }],
      assets: [
        { id: scene.backgroundAssetId, kind: "background", filename: "fondo.png", mime: "image/png" },
        { id: "11111111-1111-4111-8111-111111111111", kind: "font", filename: "fuente.ttf", mime: "font/ttf" },
      ],
      templates: [{
        id: "88888888-8888-4888-8888-888888888888",
        companyId: "33333333-3333-4333-8333-333333333333",
        type: "signature",
        name: "Firma publicada",
        version: 3,
        status: "published",
        scene,
      }],
    }} />));

    await act(async () => [...host!.querySelectorAll("button")].find(button => button.textContent === "Editar")!.click());
    const color = host.querySelector<HTMLInputElement>('[aria-label="Color del texto"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(color, "#E65313");
      color.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.querySelector<HTMLElement>('[aria-label^="Campo de Nombre completo"]')?.style.color).toBe("rgb(230, 83, 19)");

    await act(async () => [...host!.querySelectorAll("button")].find(button => button.textContent === "Cancelar edición")!.click());
    expect(host.querySelector<HTMLElement>('[aria-label^="Campo de Nombre completo"]')?.style.color).toBe("rgb(255, 255, 255)");
    expect(host.textContent).toContain("Edición cancelada. Se restauró la publicación guardada.");
  });

  it("deletes a published template after confirmation and keeps the draft editable", async () => {
    const scene = {
      width: 400, height: 100, backgroundAssetId: "22222222-2222-4222-8222-222222222222",
      fields: [],
    };
    vi.mocked(deletePublishedTemplateAction).mockResolvedValue({ ok: true, data: null });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<TemplatesScreen initialData={{
      companies: [{ id: "33333333-3333-4333-8333-333333333333", code: "SHADES", name: "Shades", active: true }],
      collaborators: [],
      assets: [{ id: scene.backgroundAssetId, kind: "background", filename: "fondo.png", mime: "image/png" }],
      templates: [{
        id: "88888888-8888-4888-8888-888888888888",
        companyId: "33333333-3333-4333-8333-333333333333",
        type: "signature",
        name: "Firma publicada",
        version: 3,
        status: "published",
        scene,
      }],
    }} />));

    const remove = [...host.querySelectorAll("button")].find(button => button.textContent === "Eliminar");
    await act(async () => remove?.click());
    expect(host.textContent).toContain("¿Eliminar publicación?");
    const confirm = [...host.querySelectorAll("button")].find(button => button.textContent === "Confirmar");
    await act(async () => confirm?.click());

    expect(deletePublishedTemplateAction).toHaveBeenCalledWith("88888888-8888-4888-8888-888888888888");
    expect(host.querySelector('[aria-label="Plantillas guardadas"]')?.textContent).not.toContain("Firma publicada");
    expect(host.textContent).toContain("Publicación eliminada. Los archivos generados se conservan.");
    expect(host.textContent).toContain("Guardar borrador");
  });
});

const backgroundData: TemplateEditorData = {
  companies: [{ id: "company", code: "CO", name: "Company", active: true }],
  collaborators: [{ id: "person", employeeNumber: "1", fullName: "Ana", email: "ana@example.com", phone: null, position: null, department: null }],
  assets: [
    { id: "first", kind: "background", filename: "first.png", mime: "image/png" },
    { id: "second", kind: "background", filename: "second.png", mime: "image/png" },
    { id: "third", kind: "background", filename: "third.png", mime: "image/png" },
    { id: "font", kind: "font", filename: "font.ttf", mime: "font/ttf" },
  ],
};
async function mountBackgroundEditor(data = backgroundData) {
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root!.render(<TemplatesScreen initialData={data} />));
}
function canvas() { return host!.querySelector<HTMLElement>('[aria-label="Editor visual de la escena"]')!; }
function choose(filename: string) { host!.querySelector<HTMLButtonElement>(`[aria-label="Seleccionar fondo ${filename}"]`)!.click(); }
function deferredSize() {
  let resolve!: (value: Awaited<ReturnType<typeof getBackgroundSizeAction>>) => void;
  const promise = new Promise<Awaited<ReturnType<typeof getBackgroundSizeAction>>>(done => { resolve = done; });
  return { promise, resolve };
}
describe("background dimension adoption", () => {
  it("adopts selected image dimensions as custom and preserves text geometry", async () => {
    await mountBackgroundEditor();
    const originalField = host!.querySelector<HTMLElement>('[aria-label^="Campo de Nombre"]')!;
    const originalPixels = [...host!.querySelectorAll<HTMLInputElement>('aside input[type="number"]')].map(input => input.value);
    vi.mocked(getBackgroundSizeAction).mockResolvedValue({ ok: true, data: { width: 750, height: 180 } });
    await act(async () => choose("second.png"));
    expect(canvas().style.aspectRatio).toBe("750 / 180");
    expect(canvas().style.backgroundImage).toContain("/second");
    expect(host!.textContent).toContain("Lienzo actual: 750 × 180 px");
    expect(host!.querySelector<HTMLInputElement>('input[name="canvasWidth"]')?.value).toBe("750");
    expect([...host!.querySelectorAll<HTMLInputElement>('aside input[type="number"]')].map(input => input.value)).toEqual(originalPixels);
    expect(originalField.style.left).toBe(`${24 / 750 * 100}%`);
  });
  it("retains both background and canvas when the selected image clips fields", async () => {
    await mountBackgroundEditor();
    vi.mocked(getBackgroundSizeAction).mockResolvedValue({ ok: true, data: { width: 100, height: 30 } });
    await act(async () => choose("second.png"));
    expect(canvas().style.aspectRatio).toBe("400 / 100");
    expect(canvas().style.backgroundImage).toContain("/first");
    expect(host!.textContent).toContain("fuera");
  });
  it("ignores outdated responses and uses the latest field edits", async () => {
    await mountBackgroundEditor();
    const older = deferredSize(), newer = deferredSize();
    vi.mocked(getBackgroundSizeAction).mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    await act(async () => choose("second.png"));
    await act(async () => choose("third.png"));
    const input = host!.querySelector<HTMLInputElement>('aside input[type="number"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "320");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => newer.resolve({ ok: true, data: { width: 900, height: 200 } }));
    await act(async () => older.resolve({ ok: true, data: { width: 600, height: 150 } }));
    expect(canvas().style.aspectRatio).toBe("900 / 200");
    expect(canvas().style.backgroundImage).toContain("/third");
    expect(host!.querySelector<HTMLInputElement>('aside input[type="number"]')?.value).toBe("320");
  });
  it("uploads and selects a new image immediately while refresh preserves unsaved edits", async () => {
    await mountBackgroundEditor();
    vi.mocked(uploadSignatureAssetAction).mockResolvedValue({ ok: true, asset: {
      id: "uploaded", kind: "background", filename: "uploaded.png", mime: "image/png", dimensions: { width: 750, height: 180 },
    } });
    await act(async () => host!.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(canvas().style.aspectRatio).toBe("750 / 180");
    expect(canvas().style.backgroundImage).toContain("/uploaded");
    expect(host!.querySelector('[aria-label="Seleccionar fondo uploaded.png"]')).toBeTruthy();
    await act(async () => root!.render(<TemplatesScreen initialData={{ ...backgroundData, assets: [...backgroundData.assets] }} />));
    expect(canvas().style.aspectRatio).toBe("750 / 180");
    expect(canvas().style.backgroundImage).toContain("/uploaded");
  });
  it("keeps a successfully uploaded but too-small image in the gallery without applying it", async () => {
    await mountBackgroundEditor();
    vi.mocked(uploadSignatureAssetAction).mockResolvedValue({ ok: true, asset: {
      id: "small", kind: "background", filename: "small.png", mime: "image/png", dimensions: { width: 100, height: 30 },
    } });
    await act(async () => host!.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(host!.querySelector('[aria-label="Seleccionar fondo small.png"]')).toBeTruthy();
    expect(canvas().style.aspectRatio).toBe("400 / 100");
    expect(canvas().style.backgroundImage).toContain("/first");
    expect(host!.textContent).toContain("fuera");
    expect(host!.textContent).toContain("Archivo cargado: small.png");
  });
  it("does not alter the scene when a font is uploaded", async () => {
    await mountBackgroundEditor();
    vi.mocked(uploadSignatureAssetAction).mockResolvedValue({ ok: true, asset: { id: "newfont", kind: "font", filename: "newfont.otf", mime: "font/otf" } });
    await act(async () => host!.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(canvas().style.aspectRatio).toBe("400 / 100");
    expect(canvas().style.backgroundImage).toContain("/first");
    expect(host!.textContent).toContain("newfont.otf");
  });
  it("preserves custom saved dimensions on initial metadata reads", async () => {
    await mountBackgroundEditor({ ...backgroundData, templates: [{
      id: "saved", companyId: "company", type: "signature", name: "Saved custom", version: 1, status: "draft",
      scene: { width: 800, height: 200, backgroundAssetId: "first", fields: [] },
    }] });
    expect(canvas().style.aspectRatio).toBe("800 / 200");
  });
  it("does not apply a pending selection after switching saved templates", async () => {
    await mountBackgroundEditor({ ...backgroundData, templates: [{
      id: "saved", companyId: "company", type: "signature", name: "Saved", version: 1, status: "published",
      scene: { width: 400, height: 100, backgroundAssetId: "first", fields: [] },
    }] });
    const pending = deferredSize();
    vi.mocked(getBackgroundSizeAction).mockReturnValueOnce(pending.promise);
    await act(async () => choose("second.png"));
    await act(async () => [...host!.querySelectorAll<HTMLButtonElement>('[aria-label="Plantillas guardadas"] button')][0].click());
    await act(async () => pending.resolve({ ok: true, data: { width: 900, height: 200 } }));
    expect(canvas().style.aspectRatio).toBe("400 / 100");
    expect(canvas().style.backgroundImage).toContain("/first");
  });
  it("keeps the current scene when background metadata fails", async () => {
    await mountBackgroundEditor();
    vi.mocked(getBackgroundSizeAction).mockResolvedValue({ ok: false, error: "Archivo no disponible." });
    await act(async () => choose("second.png"));
    expect(host!.textContent).toContain("Archivo no disponible");
    expect(canvas().style.backgroundImage).toContain("/first");
  });
});
