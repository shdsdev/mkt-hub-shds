import type { TemplateScene } from "./types";

const MAX_PAYLOAD_BYTES = 8 * 1024 * 1024;

export type RenderWorkerRequest = {
  scene: TemplateScene;
  values: Record<string, string>;
  assets: Record<string, Buffer>;
};

export type RenderWorkerResponse =
  | { ok: true; png: Buffer }
  | { ok: false; issues: Array<{ code: string; message: string }> };

export function encodeRenderRequest(input: RenderWorkerRequest): string {
  const payload = JSON.stringify({
    scene: input.scene,
    values: input.values,
    assets: Object.fromEntries(Object.entries(input.assets).map(([id, bytes]) => [id, bytes.toString("base64")])),
  });
  if (Buffer.byteLength(payload, "utf8") > MAX_PAYLOAD_BYTES) throw new Error("El payload del renderer es demasiado grande.");
  return payload;
}

export function decodeRenderRequest(payload: string): RenderWorkerRequest {
  if (Buffer.byteLength(payload, "utf8") > MAX_PAYLOAD_BYTES) throw new Error("El payload del renderer es demasiado grande.");
  const parsed = JSON.parse(payload) as { scene: TemplateScene; values: Record<string, string>; assets: Record<string, string> };
  return {
    scene: parsed.scene,
    values: parsed.values,
    assets: Object.fromEntries(Object.entries(parsed.assets).map(([id, encoded]) => [id, Buffer.from(encoded, "base64")])),
  };
}

export function decodeRenderResponse(payload: string): RenderWorkerResponse {
  const parsed = JSON.parse(payload) as { ok?: boolean; png?: string; issues?: Array<{ code: string; message: string }> };
  if (parsed.ok === true && typeof parsed.png === "string") return { ok: true, png: Buffer.from(parsed.png, "base64") };
  return { ok: false, issues: parsed.issues ?? [{ code: "renderer_failed", message: "El renderer no pudo completar el archivo." }] };
}

export const renderWorkerLimits = { maxPayloadBytes: MAX_PAYLOAD_BYTES, timeoutMs: 30_000 };
