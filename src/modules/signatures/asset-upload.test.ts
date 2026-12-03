import { beforeAll, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { readFile } from "node:fs/promises";
import { assetKindLabel, parseAssetUploadForm } from "./asset-upload";

let ttf: Buffer;

beforeAll(async () => {
  const require = createRequire(import.meta.url);
  ttf = await readFile(join(dirname(require.resolve("next/package.json")), "dist/compiled/@vercel/og/Geist-Regular.ttf"));
});

describe("signature asset upload parsing", () => {
  it.each(["", "application/octet-stream", "font/ttf"])("detects a PNG by content without kind and with MIME %s", async mime => {
    const bytes = await sharp({ create: { width: 600, height: 150, channels: 4, background: "#ffffff" } }).png().toBuffer();
    const form = new FormData();
    form.set("file", new File([new Uint8Array(bytes)], "brand.png", { type: mime }));
    expect(await parseAssetUploadForm(form)).toMatchObject({ kind: "background", mime: "image/png" });
  });
  it("detects JPEG content regardless of filename extension", async () => {
    const bytes = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#ffffff" } }).jpeg().toBuffer();
    const form = new FormData();
    form.set("file", new File([new Uint8Array(bytes)], "brand.dat"));
    expect(await parseAssetUploadForm(form)).toMatchObject({ kind: "background", mime: "image/jpeg" });
  });
  it("detects a TTF without kind or font MIME", async () => {
    const form = new FormData();
    form.set("file", new File([new Uint8Array(ttf)], "font.bin", { type: "application/octet-stream" }));
    expect(await parseAssetUploadForm(form)).toMatchObject({ kind: "font", mime: "font/ttf" });
  });
  it("recognizes an OpenType header and still checks font structure", async () => {
    const bytes = Buffer.from(ttf);
    bytes.write("OTTO", 0);
    const form = new FormData();
    form.set("file", new File([new Uint8Array(bytes)], "font.otf"));
    expect(await parseAssetUploadForm(form)).toMatchObject({ kind: "font", mime: "font/otf" });
  });
  it("rejects disguised unsupported or malformed content", async () => {
    for (const bytes of [Buffer.from("not a PNG"), Buffer.from([0, 1, 0, 0, 0, 0, 0, 0])]) {
      const form = new FormData();
      form.set("file", new File([new Uint8Array(bytes)], "image.png", { type: "image/png" }));
      await expect(parseAssetUploadForm(form)).rejects.toThrow("El archivo no tiene un formato");
    }
  });
  it("rejects oversized files before reading bytes", async () => {
    const file = new File(["x"], "huge.png");
    Object.defineProperty(file, "size", { value: 10 * 1024 * 1024 + 1 });
    const read = vi.spyOn(file, "arrayBuffer");
    const form = new FormData(); form.set("file", file);
    await expect(parseAssetUploadForm(form)).rejects.toThrow("El archivo no tiene un formato");
    expect(read).not.toHaveBeenCalled();
  });
  it("provides a visible label for uploaded asset kinds", () => {
    expect(assetKindLabel("background")).toBe("Fondo");
    expect(assetKindLabel("font")).toBe("Fuente");
  });

  it("accepts a background image and converts it to a bounded upload", async () => {
    const form = new FormData();
    form.set("kind", "background");
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
    form.set("file", new File([png], "brand.png", { type: "image/png" }));

    const result = await parseAssetUploadForm(form);

    expect(result.kind).toBe("background");
    expect(result.filename).toBe("brand.png");
    expect(result.mime).toBe("image/png");
    expect(result.bytes).toBeInstanceOf(Buffer);
  });

  it("rejects an unsupported upload kind", async () => {
    const form = new FormData();
    form.set("kind", "artifact");
    form.set("file", new File([Buffer.from("not-an-image")], "bad.txt", { type: "text/plain" }));

    await expect(parseAssetUploadForm(form)).rejects.toThrow("El archivo no tiene un formato");
  });

  it("accepts a TTF when the browser reports the legacy font MIME", async () => {
    const form = new FormData();
    form.set("kind", "font");
    form.set("file", new File([new Uint8Array(ttf)], "Geist-Regular.ttf", { type: "application/x-font-ttf" }));

    const result = await parseAssetUploadForm(form);

    expect(result.kind).toBe("font");
    expect(result.mime).toBe("font/ttf");
  });
});
