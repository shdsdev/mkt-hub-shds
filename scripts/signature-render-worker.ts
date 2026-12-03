import { decodeRenderRequest } from "../src/modules/signatures/worker-protocol";
import { renderScene } from "../src/modules/signatures/renderer";

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", chunk => { input += chunk; });
process.stdin.on("end", async () => {
  try {
    const request = decodeRenderRequest(input);
    const result = await renderScene(request.scene, request.values as never, async assetId => {
      const bytes = request.assets[assetId];
      if (!bytes) throw new Error("Missing render asset");
      return bytes;
    });
    process.stdout.write(result.ok
      ? JSON.stringify({ ok: true, png: result.png.toString("base64") })
      : JSON.stringify({ ok: false, issues: result.issues }));
  } catch {
    process.stdout.write(JSON.stringify({ ok: false, issues: [{ code: "renderer_failed", message: "El renderer no pudo procesar la solicitud." }] }));
    process.exitCode = 1;
  }
});
