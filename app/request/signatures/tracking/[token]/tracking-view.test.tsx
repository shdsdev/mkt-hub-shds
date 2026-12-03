// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExternalTrackingView } from "./tracking-view";

const mocks = vi.hoisted(() => ({
  readExternalTrackingByTokenAction: vi.fn(),
  submitExternalCorrectionByTokenAction: vi.fn(),
}));

vi.mock("../../actions", () => mocks);

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement | undefined;
let root: Root | undefined;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  vi.clearAllMocks();
});

describe("external tracking view", () => {
  it("loads the request status directly from the secure tracking link", async () => {
    mocks.readExternalTrackingByTokenAction.mockResolvedValue({
      ok: true,
      view: {
        status: "submitted",
        lines: [{ id: "line-1", fullName: "Ana Pérez", companyName: "Empresa A", products: ["signature"], status: "pending" }],
      },
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);

    await act(async () => root?.render(<ExternalTrackingView token="tracking-token" />));

    expect(mocks.readExternalTrackingByTokenAction).toHaveBeenCalledWith("tracking-token");
    expect(host.textContent).toContain("Pendiente");
    expect(host.textContent).not.toContain("Enviar código");
    expect(host.textContent).not.toContain("Consultar");
  });
});
