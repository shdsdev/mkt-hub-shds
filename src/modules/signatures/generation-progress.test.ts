import { describe, expect, it, vi } from "vitest";
import { createGenerationProgressService, summarizeGenerationProgress } from "./generation-progress";

const scope = { organizationId: "org", userId: "admin" };
const item = (id: string, generationStatus: string, artifactAssetId: string | null = null) => ({
  id, generationStatus, artifactAssetId, type: "signature",
  snapshot: { fullName: id }, lastError: generationStatus === "failed" ? "El correo no cabe." : null,
});

describe("generation progress", () => {
  it("reports real progress and only allows stored successful artifacts to download", () => {
    const progress = summarizeGenerationProgress("job", [item("Ana", "completed", "asset"), item("Luis", "failed"), item("Eva", "processing")]);
    expect(progress).toMatchObject({ total: 3, completed: 1, failed: 1, settled: 2, done: false });
    expect(progress.items[0]).toMatchObject({ name: "Ana", downloadUrl: "/utilities/signatures/history/job/items/Ana" });
    expect(progress.items[1]).toMatchObject({ error: "El correo no cabe.", downloadUrl: null });
    expect(progress.items[2].downloadUrl).toBeNull();
  });

  it("finishes on partial failure instead of keeping the app blocked", () => {
    expect(summarizeGenerationProgress("job", [item("Ana", "completed", "asset"), item("Luis", "failed")]))
      .toMatchObject({ total: 2, completed: 1, failed: 1, settled: 2, done: true });
  });

  it("authorizes access before advancing only the requested job", async () => {
    const read = vi.fn().mockResolvedValueOnce({ items: [item("Ana", "pending")] })
      .mockResolvedValueOnce({ items: [item("Ana", "completed", "asset")] });
    const process = vi.fn().mockResolvedValue("completed");
    const advance = createGenerationProgressService({ read, process });
    expect(await advance(scope, "job")).toMatchObject({ completed: 1, done: true });
    expect(process).toHaveBeenCalledExactlyOnceWith({ scope, jobId: "job" });
  });

  it("never processes unauthorized or already finished jobs", async () => {
    const process = vi.fn();
    const denied = createGenerationProgressService({ read: async () => { throw new Error("No disponible"); }, process });
    await expect(denied(scope, "other-org-job")).rejects.toThrow("No disponible");
    expect(process).not.toHaveBeenCalled();
    const finished = createGenerationProgressService({ read: async () => ({ items: [item("Ana", "completed", "asset")] }), process });
    expect(await finished(scope, "job")).toMatchObject({ done: true });
    expect(process).not.toHaveBeenCalled();
  });
});
