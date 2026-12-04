import type { CatalogKind } from "./collaborator-types";

export type CompanyUsageReferences = {
  templates: number;
  jobs: number;
  requests: number;
  profiles: number;
};

export type CatalogUsageReferences = {
  profiles: number;
  requests: number;
};

export type SignatureDeletionReferences = {
  companyUsage(organizationId: string, companyId: string): Promise<CompanyUsageReferences>;
  catalogUsage(organizationId: string, kind: CatalogKind, entryId: string): Promise<CatalogUsageReferences>;
};

const emptyCompanyUsage: CompanyUsageReferences = { templates: 0, jobs: 0, requests: 0, profiles: 0 };
const emptyCatalogUsage: CatalogUsageReferences = { profiles: 0, requests: 0 };

export function createDatabaseDeletionReferences(): SignatureDeletionReferences {
  return {
    async companyUsage(organizationId, companyId) {
      const { and, count, eq } = await import("drizzle-orm");
      const { db } = await import("@/db/client");
      const {
        signatureCollaboratorCompanyProfiles,
        signatureExternalRequestLines,
        signatureJobs,
        signatureTemplates,
      } = await import("./db");
      const [templates, jobs, requests, profiles] = await Promise.all([
        db.select({ value: count() }).from(signatureTemplates).where(and(
          eq(signatureTemplates.organizationId, organizationId),
          eq(signatureTemplates.companyId, companyId),
        )),
        db.select({ value: count() }).from(signatureJobs).where(and(
          eq(signatureJobs.organizationId, organizationId),
          eq(signatureJobs.companyId, companyId),
        )),
        db.select({ value: count() }).from(signatureExternalRequestLines).where(and(
          eq(signatureExternalRequestLines.organizationId, organizationId),
          eq(signatureExternalRequestLines.companyId, companyId),
        )),
        db.select({ value: count() }).from(signatureCollaboratorCompanyProfiles).where(and(
          eq(signatureCollaboratorCompanyProfiles.organizationId, organizationId),
          eq(signatureCollaboratorCompanyProfiles.companyId, companyId),
        )),
      ]);
      return {
        templates: Number(templates[0]?.value ?? 0),
        jobs: Number(jobs[0]?.value ?? 0),
        requests: Number(requests[0]?.value ?? 0),
        profiles: Number(profiles[0]?.value ?? 0),
      };
    },
    async catalogUsage(organizationId, kind, entryId) {
      const { and, count, eq } = await import("drizzle-orm");
      const { db } = await import("@/db/client");
      const { signatureCollaboratorCompanyProfiles, signatureExternalRequestLines } = await import("./db");
      const column = kind === "position"
        ? signatureCollaboratorCompanyProfiles.positionId
        : signatureCollaboratorCompanyProfiles.departmentId;
      const [profiles, requests] = await Promise.all([
        db.select({ value: count() }).from(signatureCollaboratorCompanyProfiles).where(and(
          eq(signatureCollaboratorCompanyProfiles.organizationId, organizationId),
          eq(column, entryId),
        )),
        kind === "position"
          ? db.select({ value: count() }).from(signatureExternalRequestLines).where(and(
            eq(signatureExternalRequestLines.organizationId, organizationId),
            eq(signatureExternalRequestLines.positionId, entryId),
          ))
          : Promise.resolve([{ value: 0 }]),
      ]);
      return {
        profiles: Number(profiles[0]?.value ?? 0),
        requests: Number(requests[0]?.value ?? 0),
      };
    },
  };
}

export function defaultDeletionReferences(): SignatureDeletionReferences {
  return createDatabaseDeletionReferences();
}

export function companyUsage(usage: CompanyUsageReferences) {
  return { ...emptyCompanyUsage, ...usage };
}

export function catalogUsage(usage: CatalogUsageReferences) {
  return { ...emptyCatalogUsage, ...usage };
}
