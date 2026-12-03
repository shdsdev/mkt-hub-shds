import "server-only";
import { createClient } from "@supabase/supabase-js";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { env } from "@/lib/env";
import { createAssetService } from "./assets";
import { createPrivateStorage } from "./storage";
import type { AssetRepository } from "./asset-types";
import { AssetMetadataRejected } from "./errors";

const repository: AssetRepository = {
  async find(organizationId, id) {
    const { db } = await import("@/db/client");
    const { signatureAssets } = await import("./db");
    const [row] = await db.select().from(signatureAssets)
      .where(and(eq(signatureAssets.organizationId, organizationId), eq(signatureAssets.id, id))).limit(1);
    return row;
  },
    async insert(asset) {
    const { db } = await import("@/db/client");
    const { signatureAssets } = await import("./db");
    try {
      const [row] = await db.insert(signatureAssets).values(asset).returning();
      if (!row) throw new Error("Asset metadata was not persisted.");
      return row;
    } catch (error) {
      const cause = error instanceof Error ? error.cause : undefined;
      const code = cause && typeof cause === "object" && "code" in cause ? cause.code : undefined;
      if (typeof code === "string" && ["23502", "23503", "23505", "23514", "22001", "22P02"].includes(code)) {
        throw new AssetMetadataRejected("Asset metadata was rejected.");
      }
      throw error;
    }
  },
  async delete(organizationId, id) {
    const { db } = await import("@/db/client");
    const { signatureAssets } = await import("./db");
    await db.delete(signatureAssets).where(and(eq(signatureAssets.organizationId, organizationId), eq(signatureAssets.id, id)));
  },
  async deleteForMaintenance(organizationId, id) {
    const { db } = await import("@/db/client");
    const { signatureAssets } = await import("./db");
    await db.transaction(async tx => {
      await tx.execute(sql`select set_config('app.signature_asset_maintenance', 'on', true)`);
      await tx.delete(signatureAssets).where(and(eq(signatureAssets.organizationId, organizationId), eq(signatureAssets.id, id)));
    });
  },
  async findTemplateReferences(organizationId, assetId) {
    const { db } = await import("@/db/client");
    const { signatureTemplateVersions } = await import("./db");
    const rows = await db.select({ status: signatureTemplateVersions.status })
      .from(signatureTemplateVersions)
      .where(and(
        eq(signatureTemplateVersions.organizationId, organizationId),
        inArray(signatureTemplateVersions.status, ["draft", "published"]),
        or(
          eq(signatureTemplateVersions.backgroundAssetId, assetId),
          sql`${signatureTemplateVersions.definition}::text LIKE ${`%${assetId}%`}`,
        ),
      ));
    return rows.map(row => row.status).filter((status): status is "draft" | "published" => status === "draft" || status === "published");
  },
};

export function defaultAssetService() {
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch(input, init) {
        const timeout = AbortSignal.timeout(15_000);
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetch(input, { ...init, signal });
      },
    },
  });
  return createAssetService(repository, createPrivateStorage(client, env.SIGNATURES_STORAGE_BUCKET));
}
