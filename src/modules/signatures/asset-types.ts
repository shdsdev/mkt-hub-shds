export type AdminScope = { userId: string; organizationId: string };
export type AssetKind = "background" | "font" | "artifact";
export type AssetUpload = { kind: AssetKind; bytes: Buffer; mime: string; filename: string };
export type AssetRecord = {
  id: string;
  organizationId: string;
  storageKey: string;
  kind: AssetKind;
  sha256: string;
  mime: string;
  byteSize: number;
  filename: string;
  version: number;
  createdBy: string;
  createdAt: Date;
};
export type StoredAsset = AssetRecord & { bytes: Buffer };
export type AssetRepository = {
  find(organizationId: string, assetId: string): Promise<AssetRecord | undefined>;
  insert(asset: AssetRecord): Promise<AssetRecord>;
  delete?(organizationId: string, assetId: string): Promise<void>;
  deleteForMaintenance?(organizationId: string, assetId: string): Promise<void>;
  findTemplateReferences?(organizationId: string, assetId: string): Promise<("draft" | "published")[]>;
};
export type PrivateAssetStorage = {
  upload(key: string, bytes: Buffer, mime: string): Promise<void>;
  download(key: string, maxBytes: number): Promise<Buffer>;
  remove(key: string): Promise<void>;
};
