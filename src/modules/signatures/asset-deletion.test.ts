import { describe, expect, it } from "vitest";
import { createAssetService } from "./assets";
import type { AssetRecord, AssetRepository, PrivateAssetStorage } from "./asset-types";

const scope = { userId: "11111111-1111-4111-8111-111111111111", organizationId: "22222222-2222-4222-8222-222222222222" };
const asset: AssetRecord = {
  id: "33333333-3333-4333-8333-333333333333",
  organizationId: scope.organizationId,
  storageKey: `${scope.organizationId}/asset.png`,
  kind: "background",
  sha256: "hash",
  mime: "image/png",
  byteSize: 10,
  filename: "asset.png",
  version: 1,
  createdBy: scope.userId,
  createdAt: new Date(),
};

function harness(references: ("draft" | "published")[] = [], maintenanceOnly = false) {
  let record: AssetRecord | undefined = asset;
  let removed = false;
  const repository: AssetRepository & {
    delete(organizationId: string, assetId: string): Promise<void>;
    findTemplateReferences(organizationId: string, assetId: string): Promise<("draft" | "published")[]>;
  } = {
    async find(organizationId, assetId) {
      return record?.organizationId === organizationId && record.id === assetId ? record : undefined;
    },
    async insert(row) { record = row; return row; },
    async delete(organizationId, assetId) {
      if (maintenanceOnly) throw new Error("normal delete path must not be used");
      if (record?.organizationId === organizationId && record.id === assetId) record = undefined;
    },
    async deleteForMaintenance(organizationId, assetId) {
      if (record?.organizationId === organizationId && record.id === assetId) record = undefined;
    },
    async findTemplateReferences() { return references; },
  };
  const storage: PrivateAssetStorage = {
    async upload() {},
    async download() { return Buffer.alloc(10); },
    async remove() { removed = true; },
  };
  return { service: createAssetService(repository, storage), get record() { return record; }, get removed() { return removed; } };
}

describe("signature asset deletion", () => {
  it("rejects an asset referenced by a draft or published template", async () => {
    for (const reference of ["draft", "published"] as const) {
      const testHarness = harness([reference]);
      await expect(testHarness.service.deleteAsset(scope, asset.id)).rejects.toMatchObject({ status: 400 });
      expect(testHarness.record).toEqual(asset);
      expect(testHarness.removed).toBe(false);
    }
  });

  it("rejects assets outside the organization without touching storage", async () => {
    const testHarness = harness();
    await expect(testHarness.service.deleteAsset({ ...scope, organizationId: "44444444-4444-4444-8444-444444444444" }, asset.id))
      .rejects.toMatchObject({ status: 404 });
    expect(testHarness.removed).toBe(false);
  });

  it("deletes unreferenced metadata and private bytes", async () => {
    const testHarness = harness();
    await testHarness.service.deleteAsset(scope, asset.id);
    expect(testHarness.record).toBeUndefined();
    expect(testHarness.removed).toBe(true);
  });

  it("requires the explicit maintenance deletion repository path", async () => {
    const testHarness = harness([], true);
    await testHarness.service.deleteAsset(scope, asset.id);
    expect(testHarness.record).toBeUndefined();
    expect(testHarness.removed).toBe(true);
  });
});
