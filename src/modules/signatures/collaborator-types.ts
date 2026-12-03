export type CatalogKind = "position" | "department";
export type CatalogEntry = { id: string; kind: CatalogKind; name: string; active: boolean };
export type Company = { id: string; code: string; name: string; active: boolean; color?: string | null };
export type CompanyLink = { companyId: string; active: boolean };
export type Collaborator = {
  id: string; employeeNumber: string; fullName: string;
  givenName?: string | null; paternalSurname?: string | null; maternalSurname?: string | null;
  email: string;
  phone: string | null; positionId: string | null; departmentId: string | null;
  revision: number; companies: CompanyLink[];
};
export type CollaboratorInput = {
  employeeNumber?: string;
  fullName?: string;
  givenName?: string | null;
  paternalSurname?: string | null;
  maternalSurname?: string | null;
  email: string; phone?: string | null;
  positionId?: string | null; departmentId?: string | null;
  companies: CompanyLink[]; expectedRevision?: number;
};
export type ImportField = "employeeNumber" | "fullName" | "email" | "phone" | "position" | "department" | "company";
export type ImportMapping = Partial<Record<ImportField, number>>;
export type ImportFile = {
  filename: string; bytes: Buffer; sheet?: string; mapping?: ImportMapping;
  commonCompanyId?: string; companyMapping?: Record<string, string>;
};
export type ImportRow = {
  row: number; values: Partial<Record<ImportField, string>>; companyIds: string[];
  targetId?: string; conflict?: string; candidates: string[]; errors: string[];
  changes: string[]; newCatalogs: { kind: CatalogKind; name: string }[];
};
export type ImportResolution = { row: number; action: "skip" | "update"; collaboratorId?: string };
export type ImportSummary = { added: number; updated: number; skipped: number };
export type ImportPreview = {
  id: string; hash: string; expiresAt: string; rows: ImportRow[];
  counts: { additions: number; changes: number; conflicts: number; errors: number; newCatalogs: number };
};
export type StoredPreview = ImportPreview & {
  actorId: string; organizationId: string; baseHash: string; summary?: ImportSummary;
};
export type CollaboratorState = {
  counter: number; collaborators: Collaborator[]; companies: Company[];
  catalogs: CatalogEntry[]; previews: StoredPreview[];
};
export interface CollaboratorRepository {
  transaction<T>(organizationId: string, work: (state: CollaboratorState) => Promise<T> | T): Promise<T>;
}
