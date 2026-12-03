import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createInternalNotifications: vi.fn(),
  listActiveOrganizationAdminIds: vi.fn(),
}));

vi.mock("@/modules/notifications", () => mocks);

import { notifySignatureRequestReceived } from "./external-request-notifications";

describe("external request notifications", () => {
  it("notifies active organization admins with a direct inbox link", async () => {
    mocks.listActiveOrganizationAdminIds.mockResolvedValue(["admin-1", "admin-2"]);

    await notifySignatureRequestReceived({
      organizationId: "org-1",
      requestId: "request-1",
      requesterName: "Javier Enriquez",
    });

    expect(mocks.createInternalNotifications).toHaveBeenCalledWith({
      organizationId: "org-1",
      recipientUserIds: ["admin-1", "admin-2"],
      subjectId: "request-1",
      type: "signature_request_received",
      title: "Nueva solicitud de firma",
      body: "Javier Enriquez envió una nueva solicitud de firma.",
      href: "/utilities/signatures/requests",
      dedupeKey: "signature-request-received:request-1",
    });
  });
});
