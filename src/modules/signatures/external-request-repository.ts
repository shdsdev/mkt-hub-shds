export type ExternalRequestProduct = "signature" | "profile";
export type ExternalRequestStatus =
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
  }>;
};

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
