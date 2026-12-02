import { describe, expect, it } from "vitest";
import { toExternalTrackingView, type ExternalRequestRecord } from "./external-request-repository";

describe("external request repository serialization", () => {
  it("returns only requester-safe line state and correction notes", () => {
    const record: ExternalRequestRecord = {
      id: "request-1",
      status: "partially_approved",
      requesterEmail: "rh@example.com",
      lines: [{
        id: "line-1",
        fullName: "Ana Pérez",
        companyName: "Empresa A",
        products: ["signature"],
        status: "correction_required",
        correctionNote: "Revisa el cargo.",
        collaboratorId: "internal-id",
        currentEmail: "private@example.com",
        internalMatchCandidates: ["private-id"],
      }],
    };

    expect(toExternalTrackingView(record)).toEqual({
      status: "partially_approved",
      lines: [{
        id: "line-1",
        fullName: "Ana Pérez",
        companyName: "Empresa A",
        products: ["signature"],
        status: "correction_required",
        correctionNote: "Revisa el cargo.",
      }],
    });
  });
});
