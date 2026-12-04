import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { decodeRenderResponse, encodeRenderRequest, renderWorkerLimits, type RenderWorkerRequest, type RenderWorkerResponse } from "./worker-protocol";

function renderWorkerCommand() {
  const bundled = process.env.NODE_ENV === "development"
    ? undefined
    : [
      path.join(process.cwd(), "signature-render-worker.mjs"),
      path.join(process.cwd(), ".next", "standalone", "signature-render-worker.mjs"),
    ].find(existsSync);
  return bundled
    ? { command: process.execPath, args: [bundled] }
    : { command: process.execPath, args: ["--import", "tsx", "scripts/signature-render-worker.ts"] };
}

export function renderInIsolatedProcess(input: RenderWorkerRequest): Promise<RenderWorkerResponse> {
  const payload = encodeRenderRequest(input);
  return new Promise((resolve) => {
    const { command, args } = renderWorkerCommand();
    const child = spawn(command, args, {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, NODE_ENV: "production" },
      windowsHide: true,
    });
    let output = "";
    let stderr = "";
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
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("error", (error: Error) => {
      console.error("[signatures] Could not start isolated renderer.", error.message);
      finish({ ok: false, issues: [{ code: "renderer_process", message: "No se pudo iniciar el renderer aislado." }] });
    });
    child.on("close", code => {
      if (code !== 0) {
        if (stderr.trim()) console.error("[signatures] Isolated renderer failed.", stderr.slice(-2000));
        finish({ ok: false, issues: [{ code: "renderer_process", message: "El renderer aislado terminó con error." }] });
      } else {
        try { finish(decodeRenderResponse(output.trim())); }
        catch { finish({ ok: false, issues: [{ code: "renderer_protocol", message: "La respuesta del renderer no es válida." }] }); }
      }
    });
    child.stdin.end(payload);
  });
}
