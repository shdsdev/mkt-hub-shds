import { createHash } from "node:crypto";
import type { AdminScope } from "./asset-types";
import type { Product } from "./types";

const productLabels: Record<Product, string> = { signature: "Firma", profile: "Perfil" };

export type SignatureDeliveryAttachment = {
  filename: string;
  bytes: Buffer;
};

export type SignatureDeliveryEmailInput = {
  collaboratorName: string;
  companyName: string;
  products: Product[];
  attachments: SignatureDeliveryAttachment[];
};

export type SignatureDeliveryEmail = {
  subject: string;
  html: string;
  attachments: Array<{
    content: string;
    filename: string;
    content_type: "image/png";
  }>;
};

export type SignatureDeliveryResult = {
  status: "skipped" | "submitted" | "failed";
  providerMessageId?: string;
  error?: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildSignatureDeliveryEmail(input: SignatureDeliveryEmailInput): SignatureDeliveryEmail {
  const labels = input.products.map(product => productLabels[product]).join(" y ");
  const name = escapeHtml(input.collaboratorName);
  const company = escapeHtml(input.companyName);
  return {
    subject: "Tus archivos de firma están listos",
    html: `<div style="font-family:Arial,sans-serif;color:#111;line-height:1.5">
  <p>Hola ${name},</p>
  <p>Los archivos solicitados para <strong>${company}</strong> ya están listos.</p>
  <p>Incluimos: <strong>${escapeHtml(labels)}</strong>.</p>
  <p>Encontrarás cada archivo como adjunto en formato PNG.</p>
  <p>Si necesitas una corrección, responde a este correo.</p>
</div>`,
    attachments: input.attachments.map(attachment => ({
      content: attachment.bytes.toString("base64"),
      filename: attachment.filename,
      content_type: "image/png" as const,
    })),
  };
}

export function signatureDeliveryIdempotencyKey(jobId: string, collaboratorId: string): string {
  const digest = createHash("sha256").update(`signature-job-email:${jobId}:${collaboratorId}`).digest("hex");
  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-5${digest.slice(12, 15)}-8${digest.slice(15, 18)}-${digest.slice(18, 30)}`;
}

type DeliveryClaim = {
  id: string;
  idempotencyKey: string;
};

export async function deliverCompletedSignatureJob(scope: AdminScope, jobId: string): Promise<SignatureDeliveryResult> {
  const { and, eq, inArray } = await import("drizzle-orm");
  const { db } = await import("@/db/client");
  const { readAsset } = await import("./assets");
  const { sendEmail } = await import("@/modules/notifications");
  const {
    signatureCompanies,
    signatureCollaborators,
    signatureDeliveries,
    signatureExternalRequestLines,
    signatureJobItems,
    signatureJobs,
  } = await import("./db");

  const [job] = await db.select({
    id: signatureJobs.id,
    organizationId: signatureJobs.organizationId,
    companyId: signatureJobs.companyId,
    createdBy: signatureJobs.createdBy,
    generationStatus: signatureJobs.generationStatus,
    deliveryMode: signatureJobs.deliveryMode,
    channel: signatureJobs.channel,
    companyName: signatureCompanies.name,
  }).from(signatureJobs)
    .innerJoin(signatureCompanies, and(
      eq(signatureCompanies.id, signatureJobs.companyId),
      eq(signatureCompanies.organizationId, scope.organizationId),
    ))
    .where(and(
      eq(signatureJobs.id, jobId),
      eq(signatureJobs.organizationId, scope.organizationId),
    ))
    .limit(1);

  if (!job) throw new Error("La generación no está disponible.");
  if (job.deliveryMode !== "automatic" || job.channel !== "email") return { status: "skipped" };
  if (job.generationStatus !== "completed") return { status: "skipped" };

  const items = await db.select({
    id: signatureJobItems.id,
    collaboratorId: signatureJobItems.collaboratorId,
    type: signatureJobItems.type,
    generationStatus: signatureJobItems.generationStatus,
    artifactAssetId: signatureJobItems.artifactAssetId,
  }).from(signatureJobItems).where(and(
    eq(signatureJobItems.organizationId, scope.organizationId),
    eq(signatureJobItems.jobId, jobId),
  ));

  if (items.length === 0 || items.some(item => item.generationStatus !== "completed" || !item.artifactAssetId)) {
    return { status: "skipped" };
  }

  const collaboratorIds = [...new Set(items.map(item => item.collaboratorId))];
  const [people, lines] = await Promise.all([
    db.select({
      id: signatureCollaborators.id,
      fullName: signatureCollaborators.fullName,
      email: signatureCollaborators.email,
    }).from(signatureCollaborators).where(and(
      eq(signatureCollaborators.organizationId, scope.organizationId),
      inArray(signatureCollaborators.id, collaboratorIds),
    )),
    db.select({
      collaboratorId: signatureExternalRequestLines.collaboratorId,
      email: signatureExternalRequestLines.email,
    }).from(signatureExternalRequestLines).where(and(
      eq(signatureExternalRequestLines.organizationId, scope.organizationId),
      eq(signatureExternalRequestLines.generationJobId, jobId),
    )),
  ]);

  const peopleById = new Map(people.map(person => [person.id, person]));
  const lineByCollaborator = new Map(lines
    .filter(line => line.collaboratorId)
    .map(line => [line.collaboratorId!, line.email]));

  async function claimDelivery(collaboratorId: string, recipient: string, key: string): Promise<DeliveryClaim | undefined> {
    const [inserted] = await db.insert(signatureDeliveries).values({
      organizationId: scope.organizationId,
      jobId: job.id,
      collaboratorId,
      companyId: job.companyId,
      event: "email",
      channel: "email",
      status: "processing",
      recipient,
      snapshot: { jobId, collaboratorId },
      attempt: 1,
      idempotencyKey: key,
      createdBy: job.createdBy,
    }).onConflictDoNothing({ target: signatureDeliveries.idempotencyKey }).returning({
      id: signatureDeliveries.id,
      idempotencyKey: signatureDeliveries.idempotencyKey,
    });
    if (inserted) return inserted;

    const [existing] = await db.select({
      id: signatureDeliveries.id,
      idempotencyKey: signatureDeliveries.idempotencyKey,
      status: signatureDeliveries.status,
      attempt: signatureDeliveries.attempt,
      recipient: signatureDeliveries.recipient,
    }).from(signatureDeliveries).where(eq(signatureDeliveries.idempotencyKey, key)).limit(1);
    if (!existing || ["submitted", "delivered", "processing"].includes(existing.status)) return undefined;
    if (existing.recipient !== recipient) return undefined;
    const [claimed] = await db.update(signatureDeliveries).set({
      status: "processing",
      attempt: existing.attempt + 1,
      lastError: null,
    }).where(and(
      eq(signatureDeliveries.id, existing.id),
      inArray(signatureDeliveries.status, ["pending", "failed"]),
    )).returning({
      id: signatureDeliveries.id,
      idempotencyKey: signatureDeliveries.idempotencyKey,
    });
    return claimed;
  }

  let submitted = 0;
  let failed = 0;
  let firstProviderMessageId: string | undefined;

  for (const collaboratorId of collaboratorIds) {
    const person = peopleById.get(collaboratorId);
    const recipient = lineByCollaborator.get(collaboratorId) ?? person?.email;
    if (!recipient) continue;
    const key = signatureDeliveryIdempotencyKey(job.id, collaboratorId);
    const claim = await claimDelivery(collaboratorId, recipient, key);
    if (!claim) continue;

    try {
      const collaboratorItems = items.filter(item => item.collaboratorId === collaboratorId);
      const attachments = await Promise.all(collaboratorItems.map(async item => {
        const asset = await readAsset(scope, item.artifactAssetId!);
        return { filename: asset.filename, bytes: asset.bytes };
      }));
      const email = buildSignatureDeliveryEmail({
        collaboratorName: person?.fullName ?? "",
        companyName: job.companyName,
        products: collaboratorItems.map(item => item.type),
        attachments,
      });
      const sent = await sendEmail({
        to: recipient,
        subject: email.subject,
        html: email.html,
        attachments: email.attachments,
        idempotencyKey: key,
      });
      if (!sent.ok) {
        failed += 1;
        await db.update(signatureDeliveries).set({
          status: "failed",
          lastError: sent.error.slice(0, 1000),
        }).where(eq(signatureDeliveries.id, claim.id));
        continue;
      }
      submitted += 1;
      firstProviderMessageId ??= sent.messageId;
      await db.update(signatureDeliveries).set({
        status: "submitted",
        providerMessageId: sent.messageId || null,
        submittedAt: new Date(),
        lastError: null,
      }).where(eq(signatureDeliveries.id, claim.id));
    } catch (error) {
      failed += 1;
      await db.update(signatureDeliveries).set({
        status: "failed",
        lastError: (error instanceof Error ? error.message : "No se pudo enviar el correo.").slice(0, 1000),
      }).where(eq(signatureDeliveries.id, claim.id));
    }
  }

  if (submitted > 0 || failed > 0) {
    await db.update(signatureJobs).set({
      deliveryStatus: failed > 0 ? "failed" : "submitted",
      updatedAt: new Date(),
    }).where(and(
      eq(signatureJobs.id, job.id),
      eq(signatureJobs.organizationId, scope.organizationId),
    ));
  }

  if (failed > 0) {
    return { status: "failed", error: "No se pudieron enviar todos los correos.", providerMessageId: firstProviderMessageId };
  }
  return submitted > 0
    ? { status: "submitted", providerMessageId: firstProviderMessageId }
    : { status: "skipped" };
}
