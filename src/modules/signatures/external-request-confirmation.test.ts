import { describe, expect, it } from "vitest";
import { createExternalRequestConfirmationService } from "./external-request-confirmation";

describe("external request confirmation", () => {
  it("stores a short-lived hashed token and consumes it once", async () => {
    const records: Array<Record<string, unknown>> = [];
    const sent: Array<{ email: string; token: string }> = [];
    const service = createExternalRequestConfirmationService({
      now: () => new Date("2026-12-02T12:00:00.000Z"),
      generateToken: () => "confirmation-token",
      repository: {
        create: async record => { records.push(record); },
        findByTokenHash: async () => records.at(-1) as never,
        consume: async () => { records[records.length - 1]!.confirmedAt = new Date("2026-12-02T12:01:00.000Z"); },
      },
      sendConfirmation: async (email, token) => { sent.push({ email, token }); },
    });

    await service.request("org", " RH@Empresa.COM ", { people: [{ fullName: "Ana", companies: [] }] });

    expect(sent).toEqual([{ email: "rh@empresa.com", token: "confirmation-token" }]);
    expect(records[0]).toMatchObject({
      organizationId: "org",
      email: "rh@empresa.com",
      payload: { people: [{ fullName: "Ana", companies: [] }] },
    });
    expect(records[0].tokenHash).not.toBe("confirmation-token");

    await expect(service.confirm("confirmation-token")).resolves.toEqual({
      organizationId: "org",
      email: "rh@empresa.com",
      payload: { people: [{ fullName: "Ana", companies: [] }] },
    });
    await expect(service.confirm("confirmation-token")).rejects.toThrow("La liga de confirmación no es válida o ya expiró.");
  });
});
