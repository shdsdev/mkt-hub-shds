import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { renderScene, type FieldKey, type TemplateScene, type TextField } from "../src/modules/signatures";

async function main() {
  const { values: options } = parseArgs({
    options: { font: { type: "string" }, out: { type: "string" } },
  });
  const require = createRequire(import.meta.url);
  const fontPath = options.font
    ? resolve(options.font)
    : join(dirname(require.resolve("next/package.json")), "dist/compiled/@vercel/og/Geist-Regular.ttf");
  const output = resolve(options.out ?? join(tmpdir(), "opencode", "signature-render-proof"));
  await mkdir(output, { recursive: true });
  const font = await readFile(fontPath);
  const data: Record<FieldKey, string> = {
    employeeNumber: "00012",
    fullName: "José Muñoz",
    position: "Marketing",
    department: "Design",
    email: "jose@example.test",
    phone: "+525512345678",
    companyName: "Example Company",
  };
  const field = (key: FieldKey, x: number, y: number, width: number, height: number, fontSize: number): TextField => ({
    id: key, key, required: true, x, y, width, height, fontSize,
    fontAssetId: "specimen-font", color: "#142f38", align: "left",
  });
  const scenes: Array<{ name: string; scene: TemplateScene }> = [
    {
      name: "signature",
      scene: {
        width: 400, height: 100, backgroundAssetId: "background",
        fields: [
          field("fullName", 110, 5, 280, 30, 20),
          field("position", 110, 38, 280, 20, 12),
          field("email", 110, 65, 280, 20, 12),
        ],
      },
    },
    {
      name: "profile",
      scene: {
        width: 1080, height: 1080, backgroundAssetId: "background",
        fields: [
          { ...field("fullName", 100, 400, 880, 120, 80), align: "center" },
          { ...field("companyName", 150, 540, 780, 80, 40), align: "center" },
          { ...field("position", 180, 640, 720, 80, 36), align: "center" },
        ],
      },
    },
  ];
  const report: Record<string, unknown> = { specimenFont: fontPath, note: "Engineering specimen, not a final corporate design." };

  for (const { name, scene } of scenes) {
    const background = await sharp({
      create: { width: scene.width, height: scene.height, channels: 3, background: "#f3f1e9" },
    }).png().toBuffer();
    const assets = async (id: string) => {
      if (id === "background") return background;
      if (id === "specimen-font") return font;
      throw new Error("Unknown proof asset");
    };
    const result = await renderScene(scene, data, assets);
    if (!result.ok) throw new Error(`${name}: ${JSON.stringify(result.issues)}`);
    const preview = await renderScene(scene, data, assets);
    if (!preview.ok || !preview.png.equals(result.png)) throw new Error("Preview and export diverged.");
    await writeFile(join(output, `${name}.png`), result.png);
    if (name === "profile") {
      const mask = Buffer.from(`<svg width="1080" height="1080"><circle cx="540" cy="540" r="540" fill="white"/></svg>`);
      await sharp(result.png).composite([{ input: mask, blend: "dest-in" }]).png()
        .toFile(join(output, "profile-circle.png"));
    }
    const longName = await renderScene(scene, { ...data, fullName: "W".repeat(80) }, assets);
    if (longName.ok || !longName.issues.some((issue) => issue.code === "text_overflow")) {
      throw new Error("The long-name overflow guard did not block export.");
    }
    report[name] = { width: result.width, height: result.height, bytes: result.png.length, previewMatchesExport: true, longNameBlocked: true };
  }
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ output, ...report }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
