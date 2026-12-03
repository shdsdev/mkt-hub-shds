// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { SignatureSectionNav } from "./signature-section-nav";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement | undefined;
let root: Root | undefined;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
});

describe("signature section navigation", () => {
  it("keeps all six sections visible and marks the active section", async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);

    await act(async () => root?.render(<SignatureSectionNav active="templates" />));

    const navigation = host.querySelector<HTMLElement>('nav[aria-label="Secciones del generador"]')!;
    expect([...navigation.children].map(child => child.textContent)).toEqual([
      "Colaboradores",
      "Solicitudes",
      "Plantillas",
      "Generaciones",
      "Historial",
      "Configuración",
    ]);
    expect(navigation.querySelector('[aria-current="page"]')?.textContent).toBe("Plantillas");
    expect(navigation.querySelector('a[href="/utilities/signatures/requests"]')?.textContent).toBe("Solicitudes");
  });
});
