// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmailDomainField } from "./email-domain-field";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
});

function renderField(value = "") {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const onChange = vi.fn();
  act(() => {
    root?.render(
      <EmailDomainField
        label="Correo empresarial"
        value={value}
        domains={["empresa.com", "@shades.com"]}
        onChange={onChange}
      />,
    );
  });
  return onChange;
}

describe("EmailDomainField", () => {
  it("keeps the domain selector without duplicate suggestion controls", () => {
    renderField("daniel.espinoza@empresa.com");

    expect(host?.querySelector('[aria-label="Dominios sugeridos"]')).toBeNull();
    expect(host?.textContent).not.toContain("Correo completo:");
    expect(host?.querySelector<HTMLInputElement>("input")?.placeholder).toBe("usuario antes del @");
  });

  it("renders the domain as a single premium selector", () => {
    renderField("daniel.espinoza@empresa.com");

    expect(host?.querySelector('[data-slot="select-trigger"]')).not.toBeNull();
    expect(host?.querySelectorAll('[data-slot="select-trigger"]')).toHaveLength(1);
  });

  it("allows a complete email when no domains are configured", async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const onChange = vi.fn();

    await act(async () => {
      root?.render(
        <EmailDomainField
          label="Correo del solicitante"
          value=""
          domains={[]}
          onChange={onChange}
        />,
      );
    });

    const input = host.querySelector<HTMLInputElement>("input")!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input, "persona@ejemplo.com");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    expect(onChange).toHaveBeenLastCalledWith("persona@ejemplo.com");
  });
});
