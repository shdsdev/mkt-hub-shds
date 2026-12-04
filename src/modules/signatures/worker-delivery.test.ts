import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  selectIndex: 0,
  finalStatus: "completed",
  deliver: vi.fn(),
}));

const candidate = {
  id: "item-1",
  organizationId: "org-1",
  jobId: "job-1",
  collaboratorId: "person-1",
  companyId: "company-1",
  templateVersionId: "version-1",
  type: "signature" as const,
  generationStatus: "pending",
  attempts: 0,
  snapshot: { fullName: "Ana" },
};
const job = {
  id: "job-1",
  organizationId: "org-1",
  companyId: "company-1",
  createdBy: "admin-1",
  generationStatus: "pending",
  deliveryMode: "automatic" as const,
  channel: "email" as const,
  snapshot: {},
};
const version = {
  id: "version-1",
  definition: {
    width: 400,
    height: 100,
    backgroundAssetId: "background-1",
    fields: [{ fontAssetId: "font-1" }],
  },
};

vi.mock("@/db/client", () => {
  const db = {
    select: () => ({
      from: () => {
        const index = state.selectIndex++;
        const rows = index === 0 ? [candidate] : index === 1 ? [job] : index === 2 ? [version] : [{ status: state.finalStatus }];
        return {
          where: () => Object.assign(Promise.resolve(rows), {
            orderBy: () => ({ limit: () => Promise.resolve(rows) }),
            limit: () => Promise.resolve(rows),
          }),
        };
      },
    }),
    update: () => ({
      set: () => ({
        where: () => Object.assign(Promise.resolve([]), {
          returning: () => Promise.resolve([candidate]),
        }),
      }),
    }),
  };
  return { db };
});

vi.mock("./assets", () => ({
  readAsset: vi.fn().mockResolvedValue({ bytes: Buffer.from("png"), filename: "ana-firma.png" }),
  storeAsset: vi.fn().mockResolvedValue({ id: "artifact-1" }),
}));
vi.mock("./worker-renderer", () => ({
  renderInIsolatedProcess: vi.fn(),
}));
vi.mock("./signature-delivery", () => ({
  deliverCompletedSignatureJob: state.deliver,
}));

import { processNextSignatureItem } from "./worker";
import { renderInIsolatedProcess } from "./worker-renderer";

describe("signature worker automatic delivery trigger", () => {
  beforeEach(() => {
    state.selectIndex = 0;
    state.finalStatus = "completed";
    state.deliver.mockReset();
    vi.mocked(renderInIsolatedProcess).mockReset();
  });

  it("delivers only after every item in the job is completed", async () => {
    vi.mocked(renderInIsolatedProcess).mockResolvedValue({ ok: true, png: Buffer.from("png") });
    state.deliver.mockResolvedValue({ status: "submitted" });

    await expect(processNextSignatureItem({ scope: { organizationId: "org-1", userId: "admin-1" }, jobId: "job-1" }))
      .resolves.toBe("completed");

    expect(state.deliver).toHaveBeenCalledExactlyOnceWith(
      { organizationId: "org-1", userId: "admin-1" },
      "job-1",
    );
  });

  it("does not deliver when generation fails", async () => {
    state.finalStatus = "failed";
    vi.mocked(renderInIsolatedProcess).mockResolvedValue({
      ok: false,
      issues: [{ code: "render_failed", message: "No se pudo renderizar." }],
    });

    await expect(processNextSignatureItem({ scope: { organizationId: "org-1", userId: "admin-1" }, jobId: "job-1" }))
      .resolves.toBe("failed");

    expect(state.deliver).not.toHaveBeenCalled();
  });
});
