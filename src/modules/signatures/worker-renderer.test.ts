import { describe, expect, it } from "vitest";
import { decodeRenderResponse, encodeRenderRequest } from "./worker-protocol";

describe("isolated signature renderer protocol", () => {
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
