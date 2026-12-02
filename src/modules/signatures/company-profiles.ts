export type CompanyProfile = {
  companyId: string;
  email: string;
  phone: string | null;
  positionId: string | null;
  departmentId: string | null;
  extension: string | null;
};

export type CompanyProfileInput = {
  companyId: string;
  email: string;
  phone?: string | null;
  positionId?: string | null;
  departmentId?: string | null;
  extension?: string | null;
};

export function mergeCompanyProfile(
  input: { existing?: CompanyProfile; incoming: CompanyProfileInput },
): CompanyProfile {
  const { existing, incoming } = input;
  return {
    companyId: incoming.companyId,
    email: incoming.email.trim().toLowerCase(),
    phone: incoming.phone === undefined ? existing?.phone ?? null : incoming.phone?.trim() || null,
    positionId: incoming.positionId === undefined ? existing?.positionId ?? null : incoming.positionId,
    departmentId: incoming.departmentId === undefined ? existing?.departmentId ?? null : incoming.departmentId,
    extension: incoming.extension === undefined ? existing?.extension ?? null : incoming.extension?.trim() || null,
  };
}
