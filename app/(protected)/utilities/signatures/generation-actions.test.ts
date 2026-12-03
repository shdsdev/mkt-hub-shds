import { beforeEach, describe, expect, it, vi } from "vitest";
import { advanceGenerationAction } from "./generation-actions";

const calls = vi.hoisted(() => ({ authorize: vi.fn(), advance: vi.fn() }));
vi.mock("@/modules/signatures", () => ({
  requireSignatureAdmin: calls.authorize,
  advanceGenerationProgress: calls.advance,
  enqueueGeneration: vi.fn(),
  previewGeneration: vi.fn(),
  SignatureError: class extends Error {},
}));
const jobId = "11111111-1111-4111-8111-111111111111";
beforeEach(() => { vi.resetAllMocks(); });

describe("generation progress action authorization", () => {
  it("rejects unauthenticated requests before processing", async () => {
    calls.authorize.mockRejectedValue(new Error("Acceso denegado"));
    expect(await advanceGenerationAction(jobId)).toEqual({ ok: false, error: "Acceso denegado" });
    expect(calls.advance).not.toHaveBeenCalled();
  });

  it("passes the server-authorized organization and job, never client scope", async () => {
    const scope = { organizationId: "org", userId: "admin" };
    calls.authorize.mockResolvedValue(scope);
    calls.advance.mockResolvedValue({ jobId, total: 0, completed: 0, failed: 0, settled: 0, done: true, items: [] });
    expect(await advanceGenerationAction(jobId)).toMatchObject({ ok: true, data: { done: true } });
    expect(calls.advance).toHaveBeenCalledExactlyOnceWith(scope, jobId);
  });
});
