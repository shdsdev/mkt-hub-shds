import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { decodeRenderResponse, encodeRenderRequest } from "./worker-protocol";

const mocks = vi.hoisted(() => ({
  spawn: vi.fn(),
  existsSync: vi.fn(),
}));

vi.mock("node:child_process", () => ({ spawn: mocks.spawn }));
vi.mock("node:fs", () => ({ existsSync: mocks.existsSync }));

import { renderInIsolatedProcess } from "./worker-renderer";

function fakeChild() {
  const child = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter & { setEncoding: ReturnType<typeof vi.fn> };
    stderr: EventEmitter & { setEncoding: ReturnType<typeof vi.fn> };
    stdin: { end: ReturnType<typeof vi.fn> };
    kill: ReturnType<typeof vi.fn>;
  };
  child.stdout = Object.assign(new EventEmitter(), { setEncoding: vi.fn() });
  child.stderr = Object.assign(new EventEmitter(), { setEncoding: vi.fn() });
  child.stdin = { end: vi.fn() };
  child.kill = vi.fn();
  mocks.spawn.mockReturnValue(child);
  return child;
}

const request = {
  scene: { width: 400, height: 100, backgroundAssetId: "bg", fields: [] },
  values: { fullName: "Ana" },
  assets: { bg: Buffer.from("background") },
};

async function settle(child: ReturnType<typeof fakeChild>) {
  child.stdout.emit("data", JSON.stringify({ ok: false, issues: [{ code: "renderer_failed", message: "falló" }] }));
  child.emit("close", 0);
}

describe("isolated signature renderer protocol", () => {
  it("runs the bundled worker when production includes it", async () => {
    mocks.existsSync.mockImplementation((file: string) => String(file).endsWith("signature-render-worker.mjs"));
    const child = fakeChild();
    const result = renderInIsolatedProcess(request);
    await settle(child);
    await expect(result).resolves.toEqual({ ok: false, issues: [{ code: "renderer_failed", message: "falló" }] });
    expect(mocks.spawn).toHaveBeenCalledWith(
      process.execPath,
      [expect.stringMatching(/signature-render-worker\.mjs$/)],
      expect.objectContaining({ windowsHide: true }),
    );
  });

  it("falls back to tsx and the TypeScript worker in development", async () => {
    mocks.existsSync.mockReturnValue(false);
    const child = fakeChild();
    const result = renderInIsolatedProcess(request);
    await settle(child);
    await expect(result).resolves.toBeDefined();
    expect(mocks.spawn).toHaveBeenCalledWith(
      process.execPath,
      ["--import", "tsx", "scripts/signature-render-worker.ts"],
      expect.objectContaining({ windowsHide: true }),
    );
  });

  it("encodes bounded asset bytes and decodes a PNG response", () => {
    const request = encodeRenderRequest({
      scene: { width: 400, height: 100, backgroundAssetId: "bg", fields: [] },
      values: { fullName: "Ana" },
      assets: { bg: Buffer.from("background") },
    });
    expect(request.length).toBeLessThan(1024 * 1024);
    expect(JSON.parse(request).assets.bg).toBe(Buffer.from("background").toString("base64"));

    const response = decodeRenderResponse(JSON.stringify({ ok: true, png: Buffer.from("png").toString("base64") }));
    expect(response.ok).toBe(true);
    if (response.ok) expect(response.png).toEqual(Buffer.from("png"));
  });

  it("rejects oversized payloads", () => {
    expect(() => encodeRenderRequest({
      scene: { width: 400, height: 100, backgroundAssetId: "bg", fields: [] },
      values: { fullName: "Ana" },
      assets: { bg: Buffer.alloc(7 * 1024 * 1024) },
    })).toThrow("demasiado grande");
  });
});
