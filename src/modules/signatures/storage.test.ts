import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { createPrivateStorage } from "./storage";

function fixture(isPublic = false) {
  const writes: string[] = [];
  const objects = new Map<string, Uint8Array>();
  const client = createClient("https://storage.example.test", "test-secret-not-real", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const path = new URL(url).pathname;
        if (path.includes("/bucket/")) {
          return Response.json({ id: "signatures-private", name: "signatures-private", public: isPublic });
        }
        if (init?.method === "POST") {
          writes.push(path);
          const headers = new Headers(init.headers);
          if (objects.has(path) && headers.get("x-upsert") !== "true") {
            return Response.json({ statusCode: "409", error: "Duplicate", message: "Already exists" }, { status: 409 });
          }
          const bytes = init.body instanceof Buffer ? init.body : Buffer.from("test");
          objects.set(path, bytes);
          return Response.json({ Key: path });
        }
        const bytes = Uint8Array.from([1, 2, 3, 4]);
        return new Response(bytes, { headers: { "content-type": "image/png" } });
      },
    },
  });
  return { storage: createPrivateStorage(client, "signatures-private"), writes };
}

describe("private signature storage adapter", () => {
  it("refuses to write into a bucket configured as public", async () => {
    const { storage, writes } = fixture(true);
    await expect(storage.upload("org/file.png", Buffer.from("test"), "image/png")).rejects.toThrow();
    expect(writes).toEqual([]);
  });

  it("refuses to download from a bucket configured as public", async () => {
    await expect(fixture(true).storage.download("org/file.png", 4)).rejects.toThrow();
  });

  it("uploads through the private SDK client and never overwrites an existing object", async () => {
    const { storage, writes } = fixture();
    await storage.upload("org/file.png", Buffer.from("test"), "image/png");
    expect(writes).toHaveLength(1);
    await expect(storage.upload("org/file.png", Buffer.from("replacement"), "image/png")).rejects.toThrow();
  });

  it("returns bounded downloaded bytes", async () => {
    expect(await fixture().storage.download("org/file.png", 4)).toEqual(Buffer.from([1, 2, 3, 4]));
  });

  it("rejects a download exceeding its immutable metadata size", async () => {
    await expect(fixture().storage.download("org/file.png", 3)).rejects.toThrow();
  });
});
