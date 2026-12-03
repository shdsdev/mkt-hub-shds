import { describe, expect, it } from "vitest";
import { buildGenerationItemLog, summarizeGenerationJob } from "./history";

describe("generation history summaries", () => {
  it("uses frozen snapshot counts and labels", () => {
    expect(summarizeGenerationJob({
      id: "job-1",
      companyName: "Shades de México",
      generationStatus: "pending",
      deliveryStatus: "pending",
      deliveryMode: "manual",
      channel: "email",
      createdAt: new Date("2026-11-30T12:00:00.000Z"),
      snapshot: {
        expectedArtifactCount: 2,
        collaborators: [{ id: "person-1" }, { id: "person-2" }],
        products: ["signature"],
      },
      itemCount: 2,
    })).toEqual(expect.objectContaining({
      id: "job-1",
      collaboratorCount: 2,
      artifactCount: 2,
      companyName: "Shades de México",
      deliveryLabel: "Descarga manual",
    }));
  });

  it("builds a per-file processing log with failures", () => {
    expect(buildGenerationItemLog({
      generationStatus: "failed",
      createdAt: new Date("2026-12-01T15:00:00.000Z"),
      completedAt: null,
      lastError: "El texto del correo no cabe.",
    })).toEqual(expect.arrayContaining([
      expect.stringContaining("Estado: failed"),
      expect.stringContaining("El texto del correo no cabe."),
    ]));
  });
});
