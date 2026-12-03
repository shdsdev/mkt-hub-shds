import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";
import { processNextSignatureItem } from "./worker";

const calls = vi.hoisted(() => ({ where: vi.fn(), limit: vi.fn().mockResolvedValue([]) }));
vi.mock("@/db/client", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: (condition: unknown) => {
          calls.where(condition);
          return { orderBy: () => ({ limit: calls.limit }) };
        },
      }),
    }),
  },
}));
vi.mock("./assets", () => ({ readAsset: vi.fn(), storeAsset: vi.fn() }));
vi.mock("./worker-renderer", () => ({ renderInIsolatedProcess: vi.fn() }));

describe("request-scoped signature processing", () => {
  it("restricts worker candidates to the authenticated organization and selected job", async () => {
    const result = await processNextSignatureItem({ scope: { organizationId: "org-1", userId: "admin" }, jobId: "job-1" });
    expect(result).toBe("idle");
    const query = new PgDialect().sqlToQuery(calls.where.mock.calls.at(-1)![0]);
    expect(query.sql).toContain('"organization_id" =');
    expect(query.sql).toContain('"job_id" =');
    expect(query.params).toEqual(expect.arrayContaining(["org-1", "job-1", "pending", "processing"]));
  });
});
