// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExternalRequestConfirmationView } from "./confirmation-view";

const mocks = vi.hoisted(() => ({
  confirmExternalRequestAction: vi.fn(),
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

describe("external request confirmation view", () => {
  it("does not offer confirmation for a link that was already used", async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);

    await act(async () => {
      root?.render(<ExternalRequestConfirmationView token="used-token" status="confirmed" />);
    });

    expect(host.textContent).toContain("Solicitud ya confirmada");
    expect(host.querySelector("button")).toBeNull();
    expect(mocks.confirmExternalRequestAction).not.toHaveBeenCalled();
  });
});
