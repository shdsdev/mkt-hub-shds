import { spawn } from "node:child_process";
import { decodeRenderResponse, encodeRenderRequest, renderWorkerLimits, type RenderWorkerRequest, type RenderWorkerResponse } from "./worker-protocol";

export function renderInIsolatedProcess(input: RenderWorkerRequest): Promise<RenderWorkerResponse> {
  const payload = encodeRenderRequest(input);
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--import", "tsx", "scripts/signature-render-worker.ts"], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { NODE_ENV: "production" },
      windowsHide: true,
    });
    let output = "";
    let settled = false;
    const finish = (response: RenderWorkerResponse) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(response);
    };
    const timer = setTimeout(() => {
      child.kill();
      finish({ ok: false, issues: [{ code: "renderer_timeout", message: "El renderer superó el tiempo permitido." }] });
    }, renderWorkerLimits.timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", chunk => { output += chunk; });
    child.on("error", () => finish({ ok: false, issues: [{ code: "renderer_process", message: "No se pudo iniciar el renderer aislado." }] }));
    child.on("close", code => {
      if (code !== 0) finish({ ok: false, issues: [{ code: "renderer_process", message: "El renderer aislado terminó con error." }] });
      else {
        try { finish(decodeRenderResponse(output.trim())); }
        catch { finish({ ok: false, issues: [{ code: "renderer_protocol", message: "La respuesta del renderer no es válida." }] }); }
      }
    });
    child.stdin.end(payload);
  });
}
