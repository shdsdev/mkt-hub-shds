import { beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { createAssetService } from "./assets";
import type { AssetRecord, AssetRepository, PrivateAssetStorage } from "./asset-types";
import { AssetMetadataRejected } from "./errors";

const scope = { userId: "11111111-1111-4111-8111-111111111111", organizationId: "22222222-2222-4222-8222-222222222222" };
const id = "33333333-3333-4333-8333-333333333333";
let png: Buffer;
let font: Buffer;

beforeAll(async () => {
  png = await sharp({ create: { width: 400, height: 100, channels: 3, background: "white" } }).png().toBuffer();
  const require = createRequire(import.meta.url);
  font = await readFile(join(dirname(require.resolve("next/package.json")), "dist/compiled/@vercel/og/Geist-Regular.ttf"));
});

function harness() {
  const records = new Map<string, AssetRecord>();
  const objects = new Map<string, Buffer>();
  const repository: AssetRepository = {
    async find(organizationId, assetId) {
      const row = records.get(assetId);
      return row?.organizationId === organizationId ? row : undefined;
    },
    async insert(row) { records.set(row.id, row); return row; },
  };
  const storage: PrivateAssetStorage = {
    async upload(key, bytes) {
      if (objects.has(key)) throw new Error("Overwrite rejected");
      objects.set(key, bytes);
    },
    async download(key) {
      const bytes = objects.get(key);
      if (!bytes) throw new Error("Missing object");
      return bytes;
    },
    async remove(key) { objects.delete(key); },
  };
  return { service: createAssetService(repository, storage), repository, storage, records, objects };
}

describe("private signature assets", () => {
  it("stores immutable UUID assets and reads the original bytes inside the owner organization", async () => {
    const { service, objects } = harness();
    const record = await service.storeAsset(scope, { kind: "background", bytes: png, mime: "image/png", filename: "background.png" });
    expect(record).toMatchObject({ organizationId: scope.organizationId, kind: "background", byteSize: png.length, version: 1 });
    expect(record.storageKey).toBe(`${scope.organizationId}/${record.id}.png`);
    expect(record.sha256).toBe(createHash("sha256").update(png).digest("hex"));
    const downloaded = await service.readAsset(scope, record.id);
    expect(downloaded.bytes.equals(png)).toBe(true);
    expect(objects.size).toBe(1);
  });

  it("stores font bytes without parsing or registering them in the rendering process", async () => {
    const { service } = harness();
    const record = await service.storeAsset(scope, { kind: "font", bytes: font, mime: "font/ttf", filename: "corporate.ttf" });
    expect(record).toMatchObject({ kind: "font", mime: "font/ttf", byteSize: font.length });
    expect((await service.readAsset(scope, record.id)).bytes.equals(font)).toBe(true);
  });

  it("does not reveal an asset from another organization", async () => {
    const { service } = harness();
    const record = await service.storeAsset(scope, { kind: "artifact", bytes: png, mime: "image/png", filename: "signature.png" });
    await expect(service.readAsset({ ...scope, organizationId: "44444444-4444-4444-8444-444444444444" }, record.id))
      .rejects.toMatchObject({ status: 404 });
  });

  it("returns not found without touching storage when metadata belongs to another organization", async () => {
    const { repository, storage } = harness();
    repository.find = async () => ({
      id, organizationId: "foreign", storageKey: `foreign/${id}.png`, kind: "background",
      sha256: "", mime: "image/png", byteSize: png.length, filename: "x.png", version: 1,
      createdBy: scope.userId, createdAt: new Date(),
    });
    storage.download = async () => { throw new Error("Wrong-organization storage access"); };
    await expect(createAssetService(repository, storage).readAsset(scope, id)).rejects.toMatchObject({ status: 404 });
  });

  it.each([
    ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "image/svg+xml"],
    ['<svg><image href="https://example.test/internal"/></svg>', "image/png"],
    ["not an image", "image/png"],
  ])("rejects raw SVG or MIME-spoofed backgrounds", async (text, mime) => {
    const { service, objects } = harness();
    await expect(service.storeAsset(scope, { kind: "background", bytes: Buffer.from(text), mime, filename: "bg.png" }))
      .rejects.toMatchObject({ status: 400 });
    expect(objects.size).toBe(0);
  });

  it("rejects declared MIME that disagrees with actual image bytes", async () => {
    const { service } = harness();
    await expect(service.storeAsset(scope, { kind: "background", bytes: png, mime: "image/jpeg", filename: "bg.jpg" }))
      .rejects.toMatchObject({ status: 400 });
  });

  it("rejects oversized images before writing them", async () => {
    const { service, objects } = harness();
    await expect(service.storeAsset(scope, { kind: "background", bytes: Buffer.alloc(10 * 1024 * 1024 + 1), mime: "image/png", filename: "bg.png" }))
      .rejects.toMatchObject({ status: 400 });
    expect(objects.size).toBe(0);
  });

  it("rejects fonts with an SFNT header but invalid table directory", async () => {
    const invalid = Buffer.alloc(32);
    invalid.writeUInt32BE(0x00010000);
    invalid.writeUInt16BE(10, 4);
    const { service, objects } = harness();
    await expect(service.storeAsset(scope, { kind: "font", bytes: invalid, mime: "font/ttf", filename: "x.ttf" }))
      .rejects.toMatchObject({ status: 400 });
    expect(objects.size).toBe(0);
  });

  it("rejects path separators and control characters in download filenames", async () => {
    for (const filename of ["../private.png", "a\\b.png", "a\r\nHeader: injected.png"]) {
      await expect(harness().service.storeAsset(scope, { kind: "artifact", bytes: png, mime: "image/png", filename }))
        .rejects.toMatchObject({ status: 400 });
    }
  });

  it("keeps two writes as separate versions instead of overwriting the old object", async () => {
    const { service, objects } = harness();
    const input = { kind: "background" as const, bytes: png, mime: "image/png", filename: "bg.png" };
    const first = await service.storeAsset(scope, input);
    const second = await service.storeAsset(scope, input);
    expect(first.id).not.toBe(second.id);
    expect(objects.size).toBe(2);
    expect((await service.readAsset(scope, first.id)).bytes.equals(png)).toBe(true);
  });

  it("cleans up the newly uploaded object if metadata insertion fails", async () => {
    const { repository, storage, objects } = harness();
    repository.insert = async () => { throw new AssetMetadataRejected("Constraint rejected"); };
    await expect(createAssetService(repository, storage).storeAsset(scope, { kind: "artifact", bytes: png, mime: "image/png", filename: "x.png" }))
      .rejects.toMatchObject({ status: 503 });
    expect(objects.size).toBe(0);
  });

  it("retains an uploaded object if an acknowledged metadata write is lost after commit", async () => {
    const { repository, storage, records, objects } = harness();
    repository.insert = async (row) => {
      records.set(row.id, row);
      throw new Error("Connection lost after commit");
    };
    const service = createAssetService(repository, storage);
    const record = await service.storeAsset(scope, { kind: "artifact", bytes: png, mime: "image/png", filename: "x.png" });
    expect((await service.readAsset(scope, record.id)).bytes.equals(png)).toBe(true);
    expect(objects.size).toBe(1);
  });

  it("fails closed when stored bytes no longer match immutable metadata", async () => {
    const { service, objects } = harness();
    const record = await service.storeAsset(scope, { kind: "artifact", bytes: png, mime: "image/png", filename: "x.png" });
    objects.set(record.storageKey, Buffer.from("corrupted"));
    await expect(service.readAsset(scope, record.id)).rejects.toMatchObject({ status: 503 });
  });
});
