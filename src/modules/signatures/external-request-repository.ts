export type ExternalRequestProduct = "signature" | "profile";
export type ExternalRequestStatus =
  | "pending_confirmation"
  | "submitted"
  | "in_review"
  | "partially_approved"
  | "ready_to_generate"
  | "generating"
  | "generated"
  | "rejected"
  | "completed";

export type ExternalRequestLineStatus =
  | "pending"
  | "correction_required"
  | "approved"
  | "rejected"
  | "generating"
  | "generated"
  | "failed";

export type ExternalRequestRecord = {
  id: string;
  status: ExternalRequestStatus;
  requesterEmail: string;
  lines: Array<{
    id: string;
    fullName: string;
    companyName: string;
    products: ExternalRequestProduct[];
    status: ExternalRequestLineStatus;
    correctionNote?: string | null;
    collaboratorId?: string | null;
    currentEmail?: string | null;
    internalMatchCandidates?: string[];
  }>;
};

export type ExternalTrackingView = {
  status: ExternalRequestStatus;
  lines: Array<{
    id: string;
    fullName: string;
    companyName: string;
    products: ExternalRequestProduct[];
    status: ExternalRequestLineStatus;
    correctionNote?: string | null;
    editable?: { email: string; position: string };
  }>;
};

export function buildExternalRequestSnapshot(input: ExternalRequestInput) {
  const people = input.people.map((person, index) => ({
    index,
    fullName: person.fullName,
  }));
  const lines = input.people.flatMap((person, personIndex) => person.companies.map(line => ({
    personIndex,
    givenName: person.givenName ?? null,
    paternalSurname: person.paternalSurname ?? null,
    maternalSurname: person.maternalSurname ?? null,
    companyId: line.companyId,
    email: normalizeEmail(line.email),
    position: line.position,
    phone: line.phone ?? null,
    extension: line.extension ?? null,
    products: line.products,
  })));
  return { people, lines };
}

export function toExternalTrackingView(record: ExternalRequestRecord): ExternalTrackingView {
  return {
    status: record.status,
    lines: record.lines.map(({ id, fullName, companyName, products, status, correctionNote }) => ({
      id,
      fullName,
      companyName,
      products,
      status,
      ...(correctionNote ? { correctionNote } : {}),
    })),
  };
}
import { normalizeEmail } from "./external-request-verification";
import type { ExternalRequestInput } from "./external-request-validation";
