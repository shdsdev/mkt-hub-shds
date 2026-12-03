import { describe, expect, it, vi } from "vitest";
import { previewGeneration } from "./generation";

const fixture = vi.hoisted(() => ({ rows: [] as unknown[][] }));
vi.mock("@/db/client", () => ({
  db: {
    select: () => {
      const rows = fixture.rows.shift()!;
      const query = {
        from: () => query,
        innerJoin: () => query,
        where: () => query,
        limit: async () => rows,
        then: (resolve: (value: unknown[]) => unknown) => Promise.resolve(rows).then(resolve),
      };
      return query;
    },
  },
}));

const scope = { organizationId: "org", userId: "admin" };
const request = { companyId: "company", collaboratorIds: ["person"], products: ["signature"] as const, deliveryMode: "manual" as const, channel: "email" as const, acknowledgedAutomaticEmail: false };
function queuePreview(version: string, email = "ana@example.invalid") {
  fixture.rows.push(
    [{ id: "company", name: "Company", active: true }],
    [{ id: "person", employeeNumber: "1", fullName: "Ana", email, phone: null, companyId: "company", active: true }],
    [{ type: "signature", id: version }],
  );
}

describe("generation identity", () => {
  it("deduplicates identical submissions but does not reuse a job after template or collaborator edits", async () => {
    queuePreview("version-1");
    const first = await previewGeneration(scope, request);
    queuePreview("version-1");
    expect((await previewGeneration(scope, request)).requestKey).toBe(first.requestKey);
    queuePreview("version-2");
    expect((await previewGeneration(scope, request)).requestKey).not.toBe(first.requestKey);
    queuePreview("version-1", "nuevo@example.invalid");
    expect((await previewGeneration(scope, request)).requestKey).not.toBe(first.requestKey);
  });
});
