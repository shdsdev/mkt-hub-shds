import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { SignatureError } from "@/modules/signatures";

const calls = vi.hoisted(() => ({ authorize: vi.fn(), read: vi.fn() }));
vi.mock("@/modules/signatures", async () => {
  const actual = await vi.importActual<typeof import("@/modules/signatures")>("@/modules/signatures");
  return { ...actual, requireSignatureAdmin: calls.authorize, readAsset: calls.read };
});

const id = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  vi.clearAllMocks();
  calls.authorize.mockResolvedValue({ organizationId: "org", userId: "user" });
  calls.read.mockResolvedValue({ bytes: Buffer.from("test"), mime: "image/png", filename: "José.png", id });
});

describe("signature private asset download", () => {
  it("requires administrator authorization before resolving any file", async () => {
    calls.authorize.mockRejectedValue(new SignatureError(403, "Forbidden"));
    const response = await GET(new Request("https://hub.test/api/asset"), { params: Promise.resolve({ assetId: id }) });
    expect(response.status).toBe(403);
    expect(calls.read).not.toHaveBeenCalled();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("returns attachments with no shared cache and an encoded filename", async () => {
    const response = await GET(new Request("https://hub.test/api/asset"), { params: Promise.resolve({ assetId: id }) });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("content-disposition")).toContain("Jos%C3%A9.png");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.text()).toBe("test");
    expect(calls.read).toHaveBeenCalledWith({ organizationId: "org", userId: "user" }, id);
  });

  it("does not reveal unexpected provider or database error messages", async () => {
    calls.read.mockRejectedValue(new Error("secret provider details"));
    const response = await GET(new Request("https://hub.test/api/asset"), { params: Promise.resolve({ assetId: id }) });
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("secret");
  });
});
