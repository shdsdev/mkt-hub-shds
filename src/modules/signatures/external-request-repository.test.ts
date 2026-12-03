import { describe, expect, it } from "vitest";
import { buildExternalRequestSnapshot, toExternalTrackingView, type ExternalRequestRecord } from "./external-request-repository";
import { signatureExternalRequestLines } from "./db";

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

  it("creates one person with separate company lines and preserves product flags", () => {
    const snapshot = buildExternalRequestSnapshot({
      people: [{
        fullName: "Ana Pérez",
        companies: [
          { companyId: "company-a", email: "ana.a@example.com", position: "Marketing", products: ["signature", "profile"] },
          { companyId: "company-b", email: "ana.b@example.com", position: "Dirección", products: ["signature"] },
        ],
      }],
    });

    expect(snapshot.people).toHaveLength(1);
    expect(snapshot.lines).toHaveLength(2);
    expect(snapshot.lines.map(line => line.email)).toEqual(["ana.a@example.com", "ana.b@example.com"]);
    expect(snapshot.lines[0].products).toEqual(["signature", "profile"]);
  });

  it("maps submitted and current snapshots to their distinct database columns", () => {
    expect(signatureExternalRequestLines.submittedSnapshot.name).toBe("submitted_snapshot");
    expect(signatureExternalRequestLines.currentSnapshot.name).toBe("current_snapshot");
  });
});
