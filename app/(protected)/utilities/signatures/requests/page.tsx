import { getExternalRequestInbox, requireSignatureAdmin } from "@/modules/signatures";
import { RequestInbox } from "./request-inbox";

export const metadata = { title: "Solicitudes · Generador de firmas" };

export default async function SignatureRequestsPage() {
  const rows = await getExternalRequestInbox(await requireSignatureAdmin());
  return <RequestInbox rows={rows} />;
}
