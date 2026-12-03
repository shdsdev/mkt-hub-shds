import "dotenv/config";
import { parseArgs } from "node:util";
import { createAdminClient } from "../src/lib/supabase/admin-client";
import { env } from "../src/lib/env";

async function main() {
  const { values } = parseArgs({ options: { apply: { type: "boolean", default: false } } });
  const bucket = env.SIGNATURES_STORAGE_BUCKET;
  const options = {
    public: false,
    fileSizeLimit: 10 * 1024 * 1024,
    allowedMimeTypes: ["image/png", "image/jpeg", "font/ttf", "font/otf"],
  };
  if (!values.apply) {
    console.log(JSON.stringify({ mode: "dry-run", bucket, options, action: "Pass --apply only for the intended Supabase project. No network or changes performed." }, null, 2));
    return;
  }
  const client = createAdminClient();
  const { data, error } = await client.storage.getBucket(bucket);
  if (data) {
    const mimes = data.allowed_mime_types ?? [];
    if (data.public || !data.file_size_limit || data.file_size_limit > options.fileSizeLimit
      || !options.allowedMimeTypes.every((mime) => mimes.includes(mime))
      || mimes.some((mime) => !options.allowedMimeTypes.includes(mime))) {
      throw new Error("Existing bucket configuration is incompatible. Refusing to modify it automatically.");
    }
    console.log("The dedicated private signature bucket is already configured.");
    return;
  }
  const status = error && "status" in error ? Number(error.status) : undefined;
  const missingBucket = status === 404 || (status === 400 && error?.message === "Bucket not found");
  if (!missingBucket) throw new Error("Could not confirm that the bucket is absent. No changes performed.");
  const result = await client.storage.createBucket(bucket, options);
  if (result.error) throw new Error("Could not create the private signature bucket.");
  console.log("Created a private signature bucket. No public or authenticated object policies were added.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Signature storage setup failed.");
  process.exitCode = 1;
});
