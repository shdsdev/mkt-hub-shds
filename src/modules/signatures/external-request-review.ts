import { normalizeEmail } from "./external-request-verification";

export function classifyExternalRequestMatch(
  email: string,
  candidates: Array<{ id: string; email: string }>,
): { kind: "none" | "suggestion" | "ambiguous"; candidates: string[] } {
  const matching = candidates.filter(candidate => normalizeEmail(candidate.email) === normalizeEmail(email)).map(candidate => candidate.id);
  if (matching.length === 0) return { kind: "none", candidates: [] };
  if (matching.length === 1) return { kind: "suggestion", candidates: matching };
  return { kind: "ambiguous", candidates: matching };
}
