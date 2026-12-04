import { createHash } from "node:crypto";
import type { AdminScope } from "./asset-types";
import { buildExternalRequestSnapshot } from "./external-request-repository";
import { validateExternalRequestInput, type ExternalRequestInput } from "./external-request-validation";
import { getExternalRequestSettings } from "./external-request-settings";
import { normalizeEmail } from "./external-request-verification";
import type { ExternalTrackingView } from "./external-request-types";
import {
  evaluateExternalRequestLineReadiness,
  getExternalRequestLineReadinessMessage,
  type ExternalRequestLineReadiness,
  type ExternalRequestLineMissingRequirement,
} from "./signature-request-readiness";

export type ExternalRequestFormData = {
  organizationId: string;
  companies: Array<{ id: string; code: string; name: string }>;
  settings: Awaited<ReturnType<typeof getExternalRequestSettings>>;
};

export type ExternalRequestInboxRow = {
  requestId: string;
  requestStatus: string;
  requesterEmail: string;
  lineId: string;
  generationJobId: string | null;
  fullName: string;
  companyName: string;
  email: string;
  phone: string | null;
  extension: string | null;
  position: string;
  products: ("signature" | "profile")[];
  lineStatus: string;
  deliveryMode: "manual" | "automatic" | null;
  deliveryStatus: string | null;
  submittedSnapshot: Record<string, unknown>;
  readiness: ExternalRequestLineReadiness;
};

export type { ExternalRequestLineReadiness, ExternalRequestLineMissingRequirement };

export type ExternalRequestConfirmationStatus = "pending" | "confirmed" | "expired" | "invalid";

async function getExternalRequestLineReadiness(
  scope: AdminScope,
  companyId: string,
  products: ("signature" | "profile")[],
): Promise<ExternalRequestLineReadiness> {
  const { db } = await import("@/db/client");
  const { and, eq, inArray } = await import("drizzle-orm");
  const { signatureAssets, signatureTemplateVersions, signatureTemplates } = await import("./db");
  const [templates, assets] = await Promise.all([
    db.select({
      type: signatureTemplates.type,
      scene: signatureTemplateVersions.definition,
    }).from(signatureTemplateVersions).innerJoin(signatureTemplates, and(
      eq(signatureTemplates.id, signatureTemplateVersions.templateId),
      eq(signatureTemplates.organizationId, scope.organizationId),
      eq(signatureTemplates.companyId, companyId),
    )).where(and(
      eq(signatureTemplateVersions.organizationId, scope.organizationId),
      eq(signatureTemplateVersions.status, "published"),
      inArray(signatureTemplates.type, products),
    )),
    db.select({
      id: signatureAssets.id,
      kind: signatureAssets.kind,
    }).from(signatureAssets).where(and(
      eq(signatureAssets.organizationId, scope.organizationId),
      inArray(signatureAssets.kind, ["background", "font"]),
    )),
  ]);
  return evaluateExternalRequestLineReadiness(
    products,
    templates,
    new Set(assets.filter(asset => asset.kind === "background").map(asset => asset.id)),
    new Set(assets.filter(asset => asset.kind === "font").map(asset => asset.id)),
  );
}

function readinessError(readiness: ExternalRequestLineReadiness): Error | null {
  const message = getExternalRequestLineReadinessMessage(readiness);
  return message ? new Error(message) : null;
}

function hashToken(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function getExternalRequestFormData(token: string): Promise<ExternalRequestFormData | null> {
  const { db } = await import("@/db/client");
  const { eq, and } = await import("drizzle-orm");
  const { signatureCompanies, signatureExternalRequestSettings } = await import("./db");
  const [settings] = await db.select().from(signatureExternalRequestSettings)
    .where(and(eq(signatureExternalRequestSettings.formTokenHash, hashToken(token)), eq(signatureExternalRequestSettings.enabled, true))).limit(1);
  if (!settings) return null;
  const companies = await db.select({
    id: signatureCompanies.id,
    code: signatureCompanies.code,
    name: signatureCompanies.name,
  }).from(signatureCompanies).where(and(eq(signatureCompanies.organizationId, settings.organizationId), eq(signatureCompanies.active, true)));
  return { organizationId: settings.organizationId, companies, settings: settings as ExternalRequestFormData["settings"] };
}

export async function createExternalRequestLink(scope: AdminScope): Promise<string> {
  const { createExternalRequestToken, hashExternalRequestToken } = await import("./external-request-settings");
  const token = createExternalRequestToken();
  const { db } = await import("@/db/client");
  const { signatureExternalRequestSettings } = await import("./db");
  await db.insert(signatureExternalRequestSettings).values({
    organizationId: scope.organizationId,
    formTokenHash: hashExternalRequestToken(token),
    formTokenCreatedAt: new Date(),
  }).onConflictDoUpdate({
    target: signatureExternalRequestSettings.organizationId,
    set: { formTokenHash: hashExternalRequestToken(token), formTokenCreatedAt: new Date(), updatedAt: new Date() },
  });
  return token;
}

export async function submitExternalRequest(
  session: { organizationId: string; email: string },
  input: ExternalRequestInput,
): Promise<{ requestId: string; trackingToken: string }> {
  const trackingToken = (await import("./external-request-settings")).createExternalRequestToken();
  return persistExternalRequest(session, input, {
    status: "submitted",
    trackingToken,
  }).then(result => ({ requestId: result.requestId, trackingToken }));
}

async function persistExternalRequest(
  session: { organizationId: string; email: string },
  input: ExternalRequestInput,
  options: {
    status: "pending_confirmation" | "submitted";
    trackingToken?: string;
    confirmationToken?: string;
    confirmationExpiresAt?: Date;
  },
): Promise<{ requestId: string }> {
  const { db } = await import("@/db/client");
  const { and, eq, inArray } = await import("drizzle-orm");
  const {
    signatureCompanies,
    signatureExternalRequestLines,
    signatureExternalRequestPeople,
    signatureExternalRequests,
    signatureExternalRequestSettings,
  } = await import("./db");
  const [settings] = await db.select().from(signatureExternalRequestSettings)
    .where(and(eq(signatureExternalRequestSettings.organizationId, session.organizationId), eq(signatureExternalRequestSettings.enabled, true))).limit(1);
  if (!settings) throw new Error("Las solicitudes externas están desactivadas.");
  const companies = await db.select({ id: signatureCompanies.id }).from(signatureCompanies)
    .where(and(eq(signatureCompanies.organizationId, session.organizationId), eq(signatureCompanies.active, true), inArray(signatureCompanies.id, input.people.flatMap(person => person.companies.map(line => line.companyId)))));
  const validated = validateExternalRequestInput(input, {
    companyIds: new Set(companies.map(company => company.id)),
    availableProducts: settings.availableProducts as ("signature" | "profile")[],
    maxPeople: 100,
  });
  const snapshot = buildExternalRequestSnapshot(validated);
  const [request] = await db.transaction(async tx => {
    const [created] = await tx.insert(signatureExternalRequests).values({
      organizationId: session.organizationId,
      requesterEmail: normalizeEmail(session.email),
      requesterEmailHash: hashToken(normalizeEmail(session.email)),
      status: options.status,
      trackingTokenHash: options.trackingToken ? hashToken(options.trackingToken) : null,
      confirmationTokenHash: options.confirmationToken ? hashToken(options.confirmationToken) : null,
      confirmationExpiresAt: options.confirmationExpiresAt,
    }).returning({ id: signatureExternalRequests.id });
    if (!created) throw new Error("No se pudo crear la solicitud.");
    const personRows = await tx.insert(signatureExternalRequestPeople).values(snapshot.people.map(person => ({
      organizationId: session.organizationId,
      requestId: created.id,
      fullName: person.fullName,
    }))).returning({ id: signatureExternalRequestPeople.id });
    await tx.insert(signatureExternalRequestLines).values(snapshot.lines.map(line => ({
      organizationId: session.organizationId,
      requestId: created.id,
      personId: personRows[line.personIndex]!.id,
      companyId: line.companyId,
      email: line.email,
      emailHash: hashToken(line.email),
      phone: line.phone,
      extension: line.extension,
      productFlags: line.products,
      submittedSnapshot: line,
      currentSnapshot: line,
    })));
    return [created] as const;
  });
  return { requestId: request.id };
}

export async function requestExternalConfirmation(
  formToken: string,
  rawEmail: string,
  input: ExternalRequestInput,
): Promise<{ requestId: string }> {
  const form = await getExternalRequestFormData(formToken);
  const email = normalizeEmail(rawEmail);
  if (!form || !form.settings.enabled) throw new Error("La liga no está disponible.");
  if (form.settings.authorizedDomainsOnly && !form.settings.authorizedDomains.some(domain => email.endsWith(`@${domain}`))) {
    throw new Error("El correo no pertenece a un dominio autorizado.");
  }
  const companies = new Set(form.companies.map(company => company.id));
  const validated = validateExternalRequestInput(input, {
    companyIds: companies,
    availableProducts: form.settings.availableProducts as ("signature" | "profile")[],
    maxPeople: 100,
  });
  const confirmationToken = (await import("./external-request-settings")).createExternalRequestToken();
  const confirmationExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  const result = await persistExternalRequest({ organizationId: form.organizationId, email }, validated, {
    status: "pending_confirmation",
    confirmationToken,
    confirmationExpiresAt,
  });
  const { sendEmail } = await import("@/modules/notifications");
  const { env } = await import("@/lib/env");
  const confirmationUrl = new URL(`/request/signatures/confirm/${confirmationToken}`, env.NEXT_PUBLIC_APP_ORIGIN).toString();
  const sent = await sendEmail({
    to: email,
    subject: "Confirma tu solicitud de firmas y perfiles",
    html: `<p>Recibimos tu solicitud.</p><p><a href="${confirmationUrl}">Confirmar y enviar solicitud</a></p><p>Este enlace vence en 30 minutos y solo puede usarse una vez.</p>`,
  });
  if (!sent.ok) throw new Error("No se pudo enviar el enlace de confirmación.");
  return result;
}

export async function confirmExternalRequest(confirmationToken: string): Promise<{ requestId: string; trackingToken: string }> {
  const { db } = await import("@/db/client");
  const { and, eq, isNull } = await import("drizzle-orm");
  const { signatureExternalRequestPeople, signatureExternalRequests } = await import("./db");
  const [pending] = await db.select().from(signatureExternalRequests).where(and(
    eq(signatureExternalRequests.confirmationTokenHash, hashToken(confirmationToken)),
    eq(signatureExternalRequests.status, "pending_confirmation"),
    isNull(signatureExternalRequests.confirmedAt),
  )).limit(1);
  if (!pending || !pending.confirmationExpiresAt || pending.confirmationExpiresAt <= new Date()) {
    throw new Error("La liga de confirmación no es válida o ya expiró.");
  }
  const trackingToken = (await import("./external-request-settings")).createExternalRequestToken();
  const [consumed] = await db.update(signatureExternalRequests).set({
    status: "submitted",
    trackingTokenHash: hashToken(trackingToken),
    confirmationExpiresAt: null,
    confirmedAt: new Date(),
    updatedAt: new Date(),
  }).where(and(
    eq(signatureExternalRequests.id, pending.id),
    eq(signatureExternalRequests.status, "pending_confirmation"),
  )).returning({ id: signatureExternalRequests.id });
  if (!consumed) throw new Error("La liga de confirmación no es válida o ya expiró.");
  const [person] = await db.select({ fullName: signatureExternalRequestPeople.fullName })
    .from(signatureExternalRequestPeople)
    .where(eq(signatureExternalRequestPeople.requestId, pending.id))
    .limit(1);
  const { notifySignatureRequestReceived } = await import("./external-request-notifications");
  await notifySignatureRequestReceived({
    organizationId: pending.organizationId,
    requestId: pending.id,
    requesterName: person?.fullName ?? pending.requesterEmail,
  });
  return { requestId: pending.id, trackingToken };
}

export async function getExternalRequestConfirmationStatus(
  confirmationToken: string,
): Promise<ExternalRequestConfirmationStatus> {
  const { db } = await import("@/db/client");
  const { eq } = await import("drizzle-orm");
  const { signatureExternalRequests } = await import("./db");
  const [request] = await db.select({
    status: signatureExternalRequests.status,
    confirmationExpiresAt: signatureExternalRequests.confirmationExpiresAt,
    confirmedAt: signatureExternalRequests.confirmedAt,
  }).from(signatureExternalRequests).where(
    eq(signatureExternalRequests.confirmationTokenHash, hashToken(confirmationToken)),
  ).limit(1);

  if (!request) return "invalid";
  if (request.confirmedAt || request.status !== "pending_confirmation") return "confirmed";
  if (!request.confirmationExpiresAt || request.confirmationExpiresAt <= new Date()) return "expired";
  return "pending";
}

export async function submitExternalRequestWithSession(
  formToken: string,
  sessionToken: string,
  input: ExternalRequestInput,
) {
  const form = await getExternalRequestFormData(formToken);
  if (!form) throw new Error("La liga no está disponible.");
  const { db } = await import("@/db/client");
  const { and, eq } = await import("drizzle-orm");
  const { signatureExternalSessions } = await import("./db");
  const [session] = await db.select().from(signatureExternalSessions).where(and(
    eq(signatureExternalSessions.organizationId, form.organizationId),
    eq(signatureExternalSessions.tokenHash, hashToken(sessionToken)),
  )).limit(1);
  if (!session || session.revokedAt || session.expiresAt <= new Date()) throw new Error("Verifica nuevamente tu correo.");
  return submitExternalRequest({ organizationId: form.organizationId, email: session.email }, input);
}

export async function getExternalTrackingView(
  trackingToken: string,
  session: { organizationId: string; email?: string },
): Promise<ExternalTrackingView | null> {
  const { db } = await import("@/db/client");
  const { and, asc, eq } = await import("drizzle-orm");
  const { signatureCompanies, signatureExternalRequestDecisions, signatureExternalRequestLines, signatureExternalRequestPeople, signatureExternalRequests } = await import("./db");
  const [request] = await db.select({
    id: signatureExternalRequests.id,
    status: signatureExternalRequests.status,
  }).from(signatureExternalRequests).where(and(
    eq(signatureExternalRequests.organizationId, session.organizationId),
    ...(session.email ? [eq(signatureExternalRequests.requesterEmail, normalizeEmail(session.email))] : []),
    eq(signatureExternalRequests.trackingTokenHash, hashToken(trackingToken)),
  )).limit(1);
  if (!request) return null;
  const lines = await db.select({
    id: signatureExternalRequestLines.id,
    fullName: signatureExternalRequestPeople.fullName,
    companyName: signatureCompanies.name,
    products: signatureExternalRequestLines.productFlags,
    status: signatureExternalRequestLines.status,
    currentSnapshot: signatureExternalRequestLines.currentSnapshot,
  }).from(signatureExternalRequestLines)
    .innerJoin(signatureExternalRequestPeople, eq(signatureExternalRequestPeople.id, signatureExternalRequestLines.personId))
    .innerJoin(signatureCompanies, eq(signatureCompanies.id, signatureExternalRequestLines.companyId))
    .where(and(eq(signatureExternalRequestLines.organizationId, session.organizationId), eq(signatureExternalRequestLines.requestId, request.id)))
    .orderBy(asc(signatureExternalRequestLines.createdAt));
  const decisions = await db.select({
    lineId: signatureExternalRequestDecisions.lineId,
    action: signatureExternalRequestDecisions.action,
    note: signatureExternalRequestDecisions.note,
  }).from(signatureExternalRequestDecisions).where(and(
    eq(signatureExternalRequestDecisions.organizationId, session.organizationId),
    eq(signatureExternalRequestDecisions.requestId, request.id),
  )).orderBy(asc(signatureExternalRequestDecisions.createdAt));
  const latest = new Map(decisions.map(decision => [decision.lineId, decision]));
  return {
    status: request.status,
    lines: lines.map(line => ({
      ...line,
      products: line.products as ("signature" | "profile")[],
      correctionNote: latest.get(line.id)?.action === "request_correction" ? latest.get(line.id)?.note : null,
      ...(line.status === "correction_required" && typeof line.currentSnapshot === "object" && line.currentSnapshot
        ? { editable: { email: String((line.currentSnapshot as Record<string, unknown>).email ?? ""), position: String((line.currentSnapshot as Record<string, unknown>).position ?? "") } }
        : {}),
    })),
  };
}

export async function readExternalTrackingByToken(trackingToken: string) {
  const { db } = await import("@/db/client");
  const { and, eq, ne } = await import("drizzle-orm");
  const { signatureExternalRequests } = await import("./db");
  const [request] = await db.select({ organizationId: signatureExternalRequests.organizationId }).from(signatureExternalRequests).where(and(
    eq(signatureExternalRequests.trackingTokenHash, hashToken(trackingToken)),
    ne(signatureExternalRequests.status, "pending_confirmation"),
  )).limit(1);
  if (!request) throw new Error("La solicitud no está disponible.");
  const view = await getExternalTrackingView(trackingToken, request);
  if (!view) throw new Error("La solicitud no está disponible.");
  return view;
}

export async function getExternalRequestInbox(scope: AdminScope): Promise<ExternalRequestInboxRow[]> {
  const { db } = await import("@/db/client");
  const { and, asc, eq, ne } = await import("drizzle-orm");
  const { signatureCompanies, signatureExternalRequestLines, signatureExternalRequestPeople, signatureExternalRequests, signatureJobs } = await import("./db");
  const rows = await db.select({
    requestId: signatureExternalRequests.id,
    requestStatus: signatureExternalRequests.status,
    requesterEmail: signatureExternalRequests.requesterEmail,
    lineId: signatureExternalRequestLines.id,
    companyId: signatureExternalRequestLines.companyId,
    generationJobId: signatureExternalRequestLines.generationJobId,
    fullName: signatureExternalRequestPeople.fullName,
    companyName: signatureCompanies.name,
    email: signatureExternalRequestLines.email,
    phone: signatureExternalRequestLines.phone,
    extension: signatureExternalRequestLines.extension,
    submittedSnapshot: signatureExternalRequestLines.submittedSnapshot,
    products: signatureExternalRequestLines.productFlags,
    lineStatus: signatureExternalRequestLines.status,
    deliveryMode: signatureJobs.deliveryMode,
    deliveryStatus: signatureJobs.deliveryStatus,
  }).from(signatureExternalRequests)
    .innerJoin(signatureExternalRequestLines, and(eq(signatureExternalRequestLines.requestId, signatureExternalRequests.id), eq(signatureExternalRequestLines.organizationId, scope.organizationId)))
    .innerJoin(signatureExternalRequestPeople, eq(signatureExternalRequestPeople.id, signatureExternalRequestLines.personId))
    .innerJoin(signatureCompanies, eq(signatureCompanies.id, signatureExternalRequestLines.companyId))
    .leftJoin(signatureJobs, and(
      eq(signatureJobs.id, signatureExternalRequestLines.generationJobId),
      eq(signatureJobs.organizationId, scope.organizationId),
    ))
    .where(and(
      eq(signatureExternalRequestLines.organizationId, scope.organizationId),
      ne(signatureExternalRequests.status, "pending_confirmation"),
    ))
    .orderBy(asc(signatureExternalRequestLines.createdAt));
  const readinessByKey = new Map<string, ExternalRequestLineReadiness>();
  return Promise.all(rows.map(async row => {
    const products = row.products as ("signature" | "profile")[];
    const key = `${row.companyId}:${[...products].sort().join(",")}`;
    let readiness = readinessByKey.get(key);
    if (!readiness) {
      readiness = await getExternalRequestLineReadiness(scope, row.companyId, products);
      readinessByKey.set(key, readiness);
    }
    return {
      ...row,
      position: typeof row.submittedSnapshot === "object" && row.submittedSnapshot && "position" in row.submittedSnapshot ? String(row.submittedSnapshot.position) : "",
      products,
      submittedSnapshot: row.submittedSnapshot,
      readiness,
    };
  }));
}

export async function decideExternalRequestLine(
  scope: AdminScope,
  input: { lineId: string; action: "approve" | "reject" | "request_correction"; note?: string | null },
) {
  const { db } = await import("@/db/client");
  const { and, eq } = await import("drizzle-orm");
  const { createCatalog, createCollaborator } = await import("./collaborators");
  const { signatureCollaboratorCompanies, signatureCollaboratorCompanyProfiles, signatureExternalRequestDecisions, signatureExternalRequestLines, signatureExternalRequestPeople } = await import("./db");
  const status = input.action === "approve" ? "approved" : input.action === "reject" ? "rejected" : "correction_required";
  let approvedCollaboratorId: string | null = null;
  let approvedPositionId: string | null = null;
  if (input.action === "approve") {
    const [line] = await db.select().from(signatureExternalRequestLines).where(and(eq(signatureExternalRequestLines.id, input.lineId), eq(signatureExternalRequestLines.organizationId, scope.organizationId))).limit(1);
    if (!line) throw new Error("La línea de solicitud no existe.");
    const readiness = await getExternalRequestLineReadiness(scope, line.companyId, line.productFlags as ("signature" | "profile")[]);
    const readinessFailure = readinessError(readiness);
    if (readinessFailure) throw readinessFailure;
    const [person] = await db.select({ fullName: signatureExternalRequestPeople.fullName }).from(signatureExternalRequestPeople).where(eq(signatureExternalRequestPeople.id, line.personId)).limit(1);
    if (!person) throw new Error("La persona de la solicitud no existe.");
    const position = typeof line.submittedSnapshot === "object" && line.submittedSnapshot && "position" in line.submittedSnapshot ? String(line.submittedSnapshot.position) : "";
    const positionEntry = position ? await createCatalog(scope, "position", position) : null;
    approvedPositionId = positionEntry?.id ?? null;
    const collaborator = line.collaboratorId
      ? { id: line.collaboratorId }
      : await createCollaborator(scope, {
        ...(typeof line.submittedSnapshot === "object" && line.submittedSnapshot && line.submittedSnapshot.givenName
          ? {
            givenName: String(line.submittedSnapshot.givenName),
            paternalSurname: String(line.submittedSnapshot.paternalSurname ?? ""),
            maternalSurname: line.submittedSnapshot.maternalSurname ? String(line.submittedSnapshot.maternalSurname) : null,
          }
          : { fullName: person.fullName }),
        email: line.email,
        phone: line.phone,
        positionId: positionEntry?.id ?? null,
        companies: [{ companyId: line.companyId, active: true }],
      });
    approvedCollaboratorId = collaborator.id;
  }
  await db.transaction(async tx => {
    const [line] = await tx.select().from(signatureExternalRequestLines).where(and(eq(signatureExternalRequestLines.id, input.lineId), eq(signatureExternalRequestLines.organizationId, scope.organizationId))).limit(1);
    if (!line) throw new Error("La línea de solicitud no existe.");
    if (["generated", "generating"].includes(line.status)) throw new Error("La línea ya fue generada y no puede modificarse.");
    if (approvedCollaboratorId) {
      await tx.insert(signatureCollaboratorCompanies).values({
        organizationId: scope.organizationId,
        collaboratorId: approvedCollaboratorId,
        companyId: line.companyId,
        active: true,
      }).onConflictDoNothing();
      await tx.insert(signatureCollaboratorCompanyProfiles).values({
        organizationId: scope.organizationId,
        collaboratorId: approvedCollaboratorId,
        companyId: line.companyId,
        email: line.email,
        phone: line.phone,
        extension: line.extension,
        positionId: approvedPositionId,
        departmentId: null,
      }).onConflictDoUpdate({
        target: [signatureCollaboratorCompanyProfiles.organizationId, signatureCollaboratorCompanyProfiles.collaboratorId, signatureCollaboratorCompanyProfiles.companyId],
        set: { email: line.email, phone: line.phone, extension: line.extension, updatedAt: new Date(), revision: line.id.length },
      });
    }
    await tx.update(signatureExternalRequestLines).set({ status, collaboratorId: approvedCollaboratorId ?? line.collaboratorId, updatedAt: new Date() }).where(eq(signatureExternalRequestLines.id, line.id));
    await tx.insert(signatureExternalRequestDecisions).values({
      organizationId: scope.organizationId,
      requestId: line.requestId,
      lineId: line.id,
      actorId: scope.userId,
      action: input.action,
      note: input.note?.trim() || null,
      snapshot: { previousStatus: line.status, nextStatus: status, note: input.note?.trim() || null },
    });
  });
}

export async function generateExternalRequestLine(scope: AdminScope, lineId: string) {
  const { db } = await import("@/db/client");
  const { and, eq } = await import("drizzle-orm");
  const { signatureExternalRequestLines } = await import("./db");
  const [line] = await db.select().from(signatureExternalRequestLines).where(and(
    eq(signatureExternalRequestLines.id, lineId),
    eq(signatureExternalRequestLines.organizationId, scope.organizationId),
  )).limit(1);
  if (!line || line.status !== "approved" || !line.collaboratorId) throw new Error("Solo se pueden generar líneas aprobadas.");
  const products = line.productFlags as ("signature" | "profile")[];
  const { enqueueGeneration, previewGeneration } = await import("./generation");
  const { getSignatureSettings } = await import("./settings");
  const settings = await getSignatureSettings(scope);
  const deliveryMode = settings.defaultDeliveryMode;
  const channel = settings.defaultChannel;
  const confirmation = {
    deliveryMode,
    channel,
    acknowledgedAutomaticEmail: deliveryMode === "automatic",
  };
  const preview = await previewGeneration(scope, {
    companyId: line.companyId,
    collaboratorIds: [line.collaboratorId],
    products,
    ...confirmation,
  });
  const result = await enqueueGeneration(scope, preview, confirmation);
  await db.update(signatureExternalRequestLines).set({ status: "generating", generationJobId: result.jobId, updatedAt: new Date() }).where(eq(signatureExternalRequestLines.id, line.id));
  return result;
}

async function findRequestByTrackingToken(trackingToken: string, email: string) {
  const { db } = await import("@/db/client");
  const { and, eq } = await import("drizzle-orm");
  const { signatureExternalRequests } = await import("./db");
  const [request] = await db.select({
    organizationId: signatureExternalRequests.organizationId,
  }).from(signatureExternalRequests).where(and(
    eq(signatureExternalRequests.trackingTokenHash, hashToken(trackingToken)),
    eq(signatureExternalRequests.requesterEmail, normalizeEmail(email)),
  )).limit(1);
  return request;
}

export async function requestExternalVerificationCode(formToken: string, rawEmail: string) {
  const form = await getExternalRequestFormData(formToken);
  const email = normalizeEmail(rawEmail);
  if (!form || !form.settings.verificationRequired) throw new Error("La liga no está disponible.");
  if (form.settings.authorizedDomainsOnly && !form.settings.authorizedDomains.some(domain => email.endsWith(`@${domain}`))) {
    throw new Error("El correo no pertenece a un dominio autorizado.");
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const { db } = await import("@/db/client");
  const { signatureExternalVerificationChallenges } = await import("./db");
  await db.insert(signatureExternalVerificationChallenges).values({
    organizationId: form.organizationId,
    email,
    emailHash: hashToken(email),
    codeHash: (await import("./external-request-verification")).hashVerificationCode(code),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });
  const { sendViaResend } = await import("@/modules/notifications");
  const sent = await sendViaResend({ to: email, subject: "Código para solicitar firmas y perfiles", html: `<p>Tu código de verificación es <strong>${code}</strong>. Vence en 10 minutos.</p>` });
  if (!sent.ok) throw new Error("No se pudo enviar el código.");
}

export async function verifyExternalVerificationCode(formToken: string, rawEmail: string, code: string) {
  const form = await getExternalRequestFormData(formToken);
  const email = normalizeEmail(rawEmail);
  if (!form) throw new Error("La liga no está disponible.");
  const { db } = await import("@/db/client");
  const { and, desc, eq } = await import("drizzle-orm");
  const { signatureExternalSessions, signatureExternalVerificationChallenges } = await import("./db");
  const { hashVerificationCode } = await import("./external-request-verification");
  const [challenge] = await db.select().from(signatureExternalVerificationChallenges).where(and(
    eq(signatureExternalVerificationChallenges.organizationId, form.organizationId),
    eq(signatureExternalVerificationChallenges.emailHash, hashToken(email)),
  )).orderBy(desc(signatureExternalVerificationChallenges.createdAt)).limit(1);
  if (!challenge || challenge.consumedAt || challenge.expiresAt <= new Date() || challenge.attempts >= 5 || challenge.codeHash !== hashVerificationCode(code)) {
    throw new Error("El código no es válido o ya expiró.");
  }
  const sessionToken = (await import("./external-request-settings")).createExternalRequestToken();
  await db.transaction(async tx => {
    await tx.update(signatureExternalVerificationChallenges).set({ consumedAt: new Date() }).where(eq(signatureExternalVerificationChallenges.id, challenge.id));
    await tx.insert(signatureExternalSessions).values({
      organizationId: form.organizationId,
      email,
      tokenHash: hashToken(sessionToken),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
  });
  return { sessionToken, email };
}

export async function requestExternalTrackingCode(trackingToken: string, rawEmail: string) {
  const email = normalizeEmail(rawEmail);
  const request = await findRequestByTrackingToken(trackingToken, email);
  if (!request) throw new Error("La solicitud no está disponible.");
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const { db } = await import("@/db/client");
  const { signatureExternalVerificationChallenges } = await import("./db");
  await db.insert(signatureExternalVerificationChallenges).values({
    organizationId: request.organizationId,
    email,
    emailHash: hashToken(email),
    codeHash: (await import("./external-request-verification")).hashVerificationCode(code),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });
  const { sendViaResend } = await import("@/modules/notifications");
  const sent = await sendViaResend({ to: email, subject: "Código para consultar tu solicitud", html: `<p>Tu código de seguimiento es <strong>${code}</strong>.</p>` });
  if (!sent.ok) throw new Error("No se pudo enviar el código.");
}

export async function verifyExternalTrackingCode(trackingToken: string, rawEmail: string, code: string) {
  const email = normalizeEmail(rawEmail);
  const request = await findRequestByTrackingToken(trackingToken, email);
  if (!request) throw new Error("La solicitud no está disponible.");
  const { db } = await import("@/db/client");
  const { and, desc, eq } = await import("drizzle-orm");
  const { signatureExternalSessions, signatureExternalVerificationChallenges } = await import("./db");
  const { hashVerificationCode } = await import("./external-request-verification");
  const [challenge] = await db.select().from(signatureExternalVerificationChallenges).where(and(
    eq(signatureExternalVerificationChallenges.organizationId, request.organizationId),
    eq(signatureExternalVerificationChallenges.emailHash, hashToken(email)),
  )).orderBy(desc(signatureExternalVerificationChallenges.createdAt)).limit(1);
  if (!challenge || challenge.consumedAt || challenge.expiresAt <= new Date() || challenge.codeHash !== hashVerificationCode(code)) throw new Error("El código no es válido o ya expiró.");
  const sessionToken = (await import("./external-request-settings")).createExternalRequestToken();
  await db.transaction(async tx => {
    await tx.update(signatureExternalVerificationChallenges).set({ consumedAt: new Date() }).where(eq(signatureExternalVerificationChallenges.id, challenge.id));
    await tx.insert(signatureExternalSessions).values({ organizationId: request.organizationId, email, tokenHash: hashToken(sessionToken), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) });
  });
  return { sessionToken, organizationId: request.organizationId, email };
}

export async function readExternalTracking(trackingToken: string, sessionToken: string) {
  const { db } = await import("@/db/client");
  const { eq } = await import("drizzle-orm");
  const { signatureExternalSessions } = await import("./db");
  const [session] = await db.select().from(signatureExternalSessions).where(eq(signatureExternalSessions.tokenHash, hashToken(sessionToken))).limit(1);
  if (!session || session.revokedAt || session.expiresAt <= new Date()) throw new Error("Verifica nuevamente tu correo.");
  const view = await getExternalTrackingView(trackingToken, { organizationId: session.organizationId, email: session.email });
  if (!view) throw new Error("La solicitud no está disponible.");
  return view;
}

export async function submitExternalCorrection(
  trackingToken: string,
  sessionToken: string,
  lineId: string,
  input: { email: string; position: string },
) {
  const { db } = await import("@/db/client");
  const { and, eq } = await import("drizzle-orm");
  const { signatureExternalRequestDecisions, signatureExternalRequestLines, signatureExternalSessions } = await import("./db");
  const [session] = await db.select().from(signatureExternalSessions).where(eq(signatureExternalSessions.tokenHash, hashToken(sessionToken))).limit(1);
  if (!session || session.revokedAt || session.expiresAt <= new Date()) throw new Error("Verifica nuevamente tu correo.");
  const [line] = await db.select().from(signatureExternalRequestLines).where(and(
    eq(signatureExternalRequestLines.id, lineId),
    eq(signatureExternalRequestLines.organizationId, session.organizationId),
  )).limit(1);
  if (!line || line.status !== "correction_required") throw new Error("Esta línea ya no admite correcciones.");
  const email = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !input.position.trim()) throw new Error("El correo y cargo son obligatorios.");
  await db.transaction(async tx => {
    await tx.update(signatureExternalRequestLines).set({
      email,
      emailHash: hashToken(email),
      currentSnapshot: { ...(line.currentSnapshot as Record<string, unknown>), email, position: input.position.trim() },
      status: "pending",
      updatedAt: new Date(),
    }).where(eq(signatureExternalRequestLines.id, line.id));
    await tx.insert(signatureExternalRequestDecisions).values({
      organizationId: session.organizationId,
      requestId: line.requestId,
      lineId: line.id,
      actorId: null,
      action: "requester_correction",
      note: null,
      snapshot: { email, position: input.position.trim() },
    });
  });
}

export async function submitExternalCorrectionByToken(
  trackingToken: string,
  lineId: string,
  input: { email: string; position: string },
) {
  const { db } = await import("@/db/client");
  const { and, eq, ne } = await import("drizzle-orm");
  const { signatureExternalRequestDecisions, signatureExternalRequestLines, signatureExternalRequests } = await import("./db");
  const email = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !input.position.trim()) throw new Error("El correo y cargo son obligatorios.");
  const [request] = await db.select({
    id: signatureExternalRequests.id,
    organizationId: signatureExternalRequests.organizationId,
  }).from(signatureExternalRequests).where(and(
    eq(signatureExternalRequests.trackingTokenHash, hashToken(trackingToken)),
    ne(signatureExternalRequests.status, "pending_confirmation"),
  )).limit(1);
  if (!request) throw new Error("La solicitud no está disponible.");
  await db.transaction(async tx => {
    const [line] = await tx.select().from(signatureExternalRequestLines).where(and(
      eq(signatureExternalRequestLines.id, lineId),
      eq(signatureExternalRequestLines.organizationId, request.organizationId),
      eq(signatureExternalRequestLines.requestId, request.id),
    )).limit(1);
    if (!line || line.status !== "correction_required") throw new Error("Esta línea ya no admite correcciones.");
    await tx.update(signatureExternalRequestLines).set({
      email,
      emailHash: hashToken(email),
      currentSnapshot: { ...(line.currentSnapshot as Record<string, unknown>), email, position: input.position.trim() },
      status: "pending",
      updatedAt: new Date(),
    }).where(eq(signatureExternalRequestLines.id, line.id));
    await tx.insert(signatureExternalRequestDecisions).values({
      organizationId: request.organizationId,
      requestId: request.id,
      lineId: line.id,
      actorId: null,
      action: "requester_correction",
      note: null,
      snapshot: { email, position: input.position.trim() },
    });
  });
}
