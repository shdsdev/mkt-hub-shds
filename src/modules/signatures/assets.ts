import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { AdminScope, AssetRecord, AssetRepository, AssetUpload, PrivateAssetStorage, StoredAsset } from "./asset-types";
import { AssetMetadataRejected, SignatureError } from "./errors";
import { validateAssetUpload } from "./schema";
import { renderLimits } from "./scene";

export function createAssetService(repository: AssetRepository, storage: PrivateAssetStorage) {
  return {
    async storeAsset(scope: AdminScope, input: AssetUpload): Promise<AssetRecord> {
      const extension = await validateAssetUpload(input);
      const id = randomUUID();
      const record: AssetRecord = {
        id, organizationId: scope.organizationId, createdBy: scope.userId,
        storageKey: `${scope.organizationId}/${id}.${extension}`,
        kind: input.kind, mime: input.mime, filename: input.filename, byteSize: input.bytes.length,
        sha256: createHash("sha256").update(input.bytes).digest("hex"),
        version: 1, createdAt: new Date(),
      };
      try {
        await storage.upload(record.storageKey, input.bytes, record.mime);
      } catch {
        throw new SignatureError(503, "No se pudo guardar el archivo privado.");
      }
      try {
        return await repository.insert(record);
      } catch (error) {
        if (!(error instanceof AssetMetadataRejected)) {
          const existing = await repository.find(scope.organizationId, id).catch(() => undefined);
          if (existing?.organizationId === scope.organizationId && existing.storageKey === record.storageKey
            && existing.sha256 === record.sha256) return existing;
          // A lost connection is not proof of rollback. Never delete potentially committed bytes.
          console.error("[signatures] Uncertain metadata outcome requires reconciliation.", { assetId: id });
          throw new SignatureError(503, "No se pudo confirmar el registro del archivo privado.");
        }
        // Only our newly created UUID is eligible for cleanup; never an older asset.
        await storage.remove(record.storageKey).catch(() => {
          console.error("[signatures] Orphaned upload requires reconciliation.", { assetId: id });
        });
        throw new SignatureError(503, "No se pudo registrar el archivo privado.");
      }
    },
    async readAsset(scope: AdminScope, id: string): Promise<StoredAsset> {
      if (!z.string().uuid().safeParse(id).success) throw new SignatureError(404, "Archivo no disponible.");
      let record: AssetRecord | undefined;
      try {
        record = await repository.find(scope.organizationId, id);
      } catch {
        throw new SignatureError(503, "No se pudo consultar el archivo privado.");
      }
      if (!record || record.organizationId !== scope.organizationId || record.id !== id) {
        throw new SignatureError(404, "Archivo no disponible.");
      }
      const extension = record.mime === "image/png" ? "png" : record.mime === "image/jpeg" ? "jpg"
        : record.mime === "font/ttf" ? "ttf" : record.mime === "font/otf" ? "otf" : undefined;
      const limit = record.kind === "font" ? renderLimits.maxFontBytes : renderLimits.maxBackgroundBytes;
      if (!extension || record.storageKey !== `${scope.organizationId}/${id}.${extension}`
        || record.byteSize < 1 || record.byteSize > limit) {
        throw new SignatureError(503, "Los metadatos del archivo no son válidos.");
      }
      try {
        const bytes = await storage.download(record.storageKey, record.byteSize);
        if (bytes.length !== record.byteSize || createHash("sha256").update(bytes).digest("hex") !== record.sha256) {
          throw new Error("Asset integrity mismatch");
        }
        return { ...record, bytes };
      } catch {
        throw new SignatureError(503, "No se pudo verificar el archivo privado.");
      }
    },
    async getAssetDeletionBlocker(scope: AdminScope, id: string): Promise<"draft" | "published" | undefined> {
      if (!z.string().uuid().safeParse(id).success) throw new SignatureError(404, "Archivo no disponible.");
      const record = await repository.find(scope.organizationId, id);
      if (!record || record.organizationId !== scope.organizationId || record.id !== id) {
        throw new SignatureError(404, "Archivo no disponible.");
      }
      if (!repository.findTemplateReferences) throw new SignatureError(503, "No se pudo verificar el uso del archivo.");
      const references = await repository.findTemplateReferences(scope.organizationId, id);
      return references.includes("published") ? "published" : references.includes("draft") ? "draft" : undefined;
    },
    async deleteAsset(scope: AdminScope, id: string): Promise<void> {
      const record = await repository.find(scope.organizationId, id);
      if (!record || record.organizationId !== scope.organizationId || record.id !== id) {
        throw new SignatureError(404, "Archivo no disponible.");
      }
      const blocker = await this.getAssetDeletionBlocker(scope, id);
      if (blocker) {
        throw new SignatureError(400, blocker === "published"
          ? "No se puede eliminar: el asset está usado por una plantilla publicada."
          : "No se puede eliminar: el asset está usado por un borrador.");
      }
      if (!repository.deleteForMaintenance) throw new SignatureError(503, "No se pudo eliminar el registro del archivo.");
      await repository.deleteForMaintenance(scope.organizationId, id);
      try {
        await storage.remove(record.storageKey);
      } catch {
        console.error("[signatures] Asset metadata deleted but private bytes require reconciliation.", { assetId: id });
        throw new SignatureError(503, "El registro se eliminó, pero el archivo privado requiere reconciliación.");
      }
    },
  };
}

export async function storeAsset(scope: AdminScope, input: AssetUpload): Promise<AssetRecord> {
  const { defaultAssetService } = await import("./asset-adapters");
  return defaultAssetService().storeAsset(scope, input);
}

export async function readAsset(scope: AdminScope, id: string): Promise<StoredAsset> {
  const { defaultAssetService } = await import("./asset-adapters");
  return defaultAssetService().readAsset(scope, id);
}

export async function getAssetDeletionBlocker(scope: AdminScope, id: string): Promise<"draft" | "published" | undefined> {
  const { defaultAssetService } = await import("./asset-adapters");
  return defaultAssetService().getAssetDeletionBlocker(scope, id);
}

export async function deleteAsset(scope: AdminScope, id: string): Promise<void> {
  const { defaultAssetService } = await import("./asset-adapters");
  return defaultAssetService().deleteAsset(scope, id);
}
