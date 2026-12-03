import { randomUUID } from "node:crypto";
import type { AdminScope } from "./asset-types";
import type { CollaboratorRepository, Company } from "./collaborator-types";
import { SignatureError } from "./errors";
import { isCompanyColor } from "./company-color";

const normalizeCode = (value: string) => value.trim().toUpperCase();

export type CompanyInput = { code: string; name: string; color?: string | null };

function normalizeColor(value?: string | null): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (!isCompanyColor(value)) throw new SignatureError(400, "Indica un color hexadecimal válido, por ejemplo #E65313.");
  return value.toUpperCase();
}

export function createCompanyService(repository: CollaboratorRepository, authorize: () => Promise<AdminScope>) {
  return {
    async createCompany(scope: AdminScope, input: CompanyInput): Promise<Company> {
      const current = await authorize();
      if (current.organizationId !== scope.organizationId || current.userId !== scope.userId) {
        throw new SignatureError(403, "No tienes permiso para esta organización.");
      }
      return repository.transaction(scope.organizationId, state => {
        const code = normalizeCode(input.code);
        const name = input.name.trim();
        if (!code || code.length > 64 || !/^[A-Z0-9_-]+$/.test(code)) {
          throw new SignatureError(400, "Indica un código de empresa válido.");
        }
        if (!name || name.length > 160) throw new SignatureError(400, "Indica un nombre de empresa válido.");
        if (state.companies.some(company => company.code.toUpperCase() === code)) {
          throw new SignatureError(400, "El código de empresa ya existe.");
        }
        const company = { id: randomUUID(), code, name, active: true, color: normalizeColor(input.color) };
        state.companies.push(company);
        return company;
      });
    },
    async updateCompanyColor(scope: AdminScope, companyId: string, color?: string | null): Promise<Company> {
      const current = await authorize();
      if (current.organizationId !== scope.organizationId || current.userId !== scope.userId) {
        throw new SignatureError(403, "No tienes permiso para esta organización.");
      }
      const normalized = normalizeColor(color);
      return repository.transaction(scope.organizationId, state => {
        const company = state.companies.find(entry => entry.id === companyId);
        if (!company) throw new SignatureError(404, "Empresa no encontrada.");
        company.color = normalized;
        return company;
      });
    },
  };
}

async function service() {
  const [{ collaboratorRepository }, { requireSignatureAdmin }] = await Promise.all([
    import("./collaborator-repository"),
    import("./access"),
  ]);
  return createCompanyService(collaboratorRepository, requireSignatureAdmin);
}

export async function createCompany(scope: AdminScope, input: CompanyInput) {
  return (await service()).createCompany(scope, input);
}

export async function updateCompanyColor(scope: AdminScope, companyId: string, color?: string | null) {
  return (await service()).updateCompanyColor(scope, companyId, color);
}
