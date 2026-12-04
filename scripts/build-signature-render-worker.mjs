import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const outfile = path.join(process.cwd(), ".next", "standalone", "signature-render-worker.mjs");
await mkdir(path.dirname(outfile), { recursive: true });
await build({
  entryPoints: [path.join(process.cwd(), "scripts", "signature-render-worker.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  sourcemap: false,
  logLevel: "info",
});
