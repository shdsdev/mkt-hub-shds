import { createInternalNotifications, listActiveOrganizationAdminIds } from "@/modules/notifications";

export async function notifySignatureRequestReceived(input: {
  organizationId: string;
  requestId: string;
  requesterName: string;
}): Promise<void> {
  const recipientUserIds = await listActiveOrganizationAdminIds(input.organizationId);
  await createInternalNotifications({
    organizationId: input.organizationId,
    recipientUserIds,
    subjectId: input.requestId,
    type: "signature_request_received",
    title: "Nueva solicitud de firma",
    body: `${input.requesterName} envió una nueva solicitud de firma.`,
    href: "/utilities/signatures/requests",
    dedupeKey: `signature-request-received:${input.requestId}`,
  });
}
