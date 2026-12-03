import { createHash } from "node:crypto";

export type LocalDeliveryInput = {
  idempotencyKey: string;
  recipient: string;
  subject: string;
  artifactNames: string[];
};

export async function createLocalDelivery(input: LocalDeliveryInput): Promise<{ providerMessageId: string; status: "submitted" }> {
  const digest = createHash("sha256").update(`${input.idempotencyKey}:${input.recipient}:${input.subject}:${input.artifactNames.join(",")}`).digest("hex").slice(0, 16);
  return { providerMessageId: `local-${digest}`, status: "submitted" };
}
