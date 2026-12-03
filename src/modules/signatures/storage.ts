import type { SupabaseClient } from "@supabase/supabase-js";
import type { PrivateAssetStorage } from "./asset-types";

export function createPrivateStorage(client: SupabaseClient, bucket: string): PrivateAssetStorage {
  async function assertPrivate() {
    const { data, error } = await client.storage.getBucket(bucket);
    if (error || !data || data.public !== false) throw new Error("Private signature bucket is not configured.");
  }
  return {
    async upload(key, bytes, mime) {
      await assertPrivate();
      const { error } = await client.storage.from(bucket).upload(key, bytes, { contentType: mime, upsert: false });
      if (error) throw new Error("Private upload failed.");
    },
    async download(key, maxBytes) {
      await assertPrivate();
      const { data, error } = await client.storage.from(bucket).download(key);
      if (error || !data || data.size > maxBytes) throw new Error("Private download failed.");
      return Buffer.from(await data.arrayBuffer());
    },
    async remove(key) {
      await assertPrivate();
      const { error } = await client.storage.from(bucket).remove([key]);
      if (error) throw new Error("Private cleanup failed.");
    },
  };
}
