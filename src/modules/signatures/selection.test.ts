import { describe, expect, it } from "vitest";
import { buildGenerationSnapshot, validateGenerationConfirmation, validateGenerationSelection } from "./selection";

const companyId = "33333333-3333-4333-8333-333333333333";
const collaborator = (id: string, active = true) => ({ id, companyId, active, email: `${id}@example.invalid`, fullName: id });

describe("generation selection validation", () => {
  it("accepts one company, active collaborators and requested products", () => {
    const result = validateGenerationSelection({
      companyId,
      collaboratorIds: ["11111111-1111-4111-8111-111111111111"],
      products: ["signature"],
      collaborators: [collaborator("11111111-1111-4111-8111-111111111111")],
      templates: { signature: true, profile: false },
      maxBatchSize: 300,
    });
    expect(result.ok).toBe(true);
  });

  it("rejects inactive associations, unrelated IDs, missing templates and batches over 300", () => {
    const result = validateGenerationSelection({
      companyId,
      collaboratorIds: Array.from({ length: 301 }, (_, index) => `${String(index).padStart(8, "0")}-1111-4111-8111-111111111111`),
      products: ["profile"],
      collaborators: [collaborator("22222222-2222-4222-8222-222222222222", false)],
      templates: { signature: true, profile: false },
      maxBatchSize: 300,
    });
    expect(result).toEqual(expect.objectContaining({ ok: false, issues: expect.arrayContaining([
      expect.stringContaining("300"),
      expect.stringContaining("activos"),
      expect.stringContaining("plantilla"),
    ]) }));
  });

  it("requires explicit acknowledgement for automatic email and freezes the selected inputs", () => {
    const selection = {
      companyId,
      collaboratorIds: ["11111111-1111-4111-8111-111111111111"],
      products: ["signature"] as const,
      collaborators: [collaborator("11111111-1111-4111-8111-111111111111")],
      templates: { signature: true, profile: false },
      maxBatchSize: 300,
    };
    expect(validateGenerationConfirmation({ deliveryMode: "automatic", channel: "email", acknowledgedAutomaticEmail: false })).toEqual(expect.objectContaining({ ok: false }));
    expect(validateGenerationConfirmation({ deliveryMode: "automatic", channel: "email", acknowledgedAutomaticEmail: true })).toEqual({ ok: true });
    const snapshot = buildGenerationSnapshot(selection);
    expect(snapshot).toEqual(expect.objectContaining({ companyId, products: ["signature"], collaboratorIds: selection.collaboratorIds, expectedArtifactCount: 1 }));
  });
});
