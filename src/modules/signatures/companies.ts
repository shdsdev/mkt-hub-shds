import { randomUUID } from "node:crypto";
import type { AdminScope } from "./asset-types";
import type { CollaboratorRepository, Company } from "./collaborator-types";
import { SignatureError } from "./errors";
import { isCompanyColor } from "./company-color";
import type { SignatureDeletionReferences } from "./deletion-references";

const normalizeCode = (value: string) => value.trim().toUpperCase();

function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export type CompanyInput = { code: string; name: string; color?: string | null };

function normalizeColor(value?: string | null): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (!isCompanyColor(value)) throw new SignatureError(400, "Indica un color hexadecimal válido, por ejemplo #E65313.");
  return value.toUpperCase();
}

export function createCompanyService(
  repository: CollaboratorRepository,
  authorize: () => Promise<AdminScope>,
  references?: SignatureDeletionReferences,
) {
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
    async deleteCompany(scope: AdminScope, companyId: string): Promise<void> {
      const current = await authorize();
      if (current.organizationId !== scope.organizationId || current.userId !== scope.userId) {
        throw new SignatureError(403, "No tienes permiso para esta organización.");
      }
      return repository.transaction(scope.organizationId, async state => {
        const company = state.companies.find(entry => entry.id === companyId);
        if (!company) throw new SignatureError(404, "Empresa no encontrada.");
        const collaborators = state.collaborators.filter(person => person.companies.some(link => link.companyId === companyId));
        const usage = await references?.companyUsage(scope.organizationId, companyId)
          ?? { templates: 0, jobs: 0, requests: 0, profiles: 0 };
        const blockers = [
          collaborators.length ? plural(collaborators.length, "colaborador", "colaboradores") : null,
          usage.profiles ? plural(usage.profiles, "perfil de empresa", "perfiles de empresa") : null,
          usage.templates ? plural(usage.templates, "plantilla", "plantillas") : null,
          usage.jobs ? plural(usage.jobs, "generación", "generaciones") : null,
          usage.requests ? plural(usage.requests, "solicitud", "solicitudes") : null,
        ].filter(Boolean);
        if (blockers.length > 0) {
          throw new SignatureError(400, `No se puede eliminar: la empresa está en uso por ${blockers.join(", ")}.`);
        }
        state.companies = state.companies.filter(entry => entry.id !== companyId);
      });
    },
  };
}

async function service() {
  const [{ collaboratorRepository }, { requireSignatureAdmin }, { defaultDeletionReferences }] = await Promise.all([
    import("./collaborator-repository"),
    import("./access"),
    import("./deletion-references"),
  ]);
  return createCompanyService(collaboratorRepository, requireSignatureAdmin, defaultDeletionReferences());
}

export async function createCompany(scope: AdminScope, input: CompanyInput) {
  return (await service()).createCompany(scope, input);
}

export async function updateCompanyColor(scope: AdminScope, companyId: string, color?: string | null) {
  return (await service()).updateCompanyColor(scope, companyId, color);
}

export async function deleteCompany(scope: AdminScope, companyId: string) {
  return (await service()).deleteCompany(scope, companyId);
}
