import { and, asc, eq, sql } from "drizzle-orm";
import type { db as database } from "@/db/client";
import {
  signatureCatalogEntries as catalogs, signatureCollaborators as collaborators,
  signatureCollaboratorCompanies as links, signatureCompanies as companies,
  signatureEmployeeCounters as counters, signatureImportPreviews as previews,
} from "./db";
import type { CollaboratorRepository, CollaboratorState } from "./collaborator-types";
import { fail } from "./collaborators";

export function createDatabaseCollaboratorRepository(db: typeof database): CollaboratorRepository {
  return {
    transaction: (organizationId, work) => db.transaction(async tx => {
      // All Task 3 reads/writes serialize per organization, including manual numbers,
      // catalog creation and preview commits. This works across processes.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`signature-collaborators:${organizationId}`}, 0))`);
      await tx.insert(counters).values({ organizationId }).onConflictDoNothing();
      const [counter] = await tx.select().from(counters).where(eq(counters.organizationId, organizationId)).for("update");
      const people = await tx.select().from(collaborators).where(eq(collaborators.organizationId, organizationId)).orderBy(asc(collaborators.id)).limit(20001).for("update");
      if (people.length > 20000) fail("Esta organización excede el límite operativo de 20 000 colaboradores.");
      const companyRows = await tx.select().from(companies).where(eq(companies.organizationId, organizationId)).orderBy(asc(companies.id)).for("update");
      const catalogRows = await tx.select().from(catalogs).where(eq(catalogs.organizationId, organizationId)).orderBy(asc(catalogs.id)).for("update");
      const linkRows = await tx.select().from(links).where(eq(links.organizationId, organizationId)).orderBy(asc(links.companyId)).for("update");
      const previewRows = await tx.select().from(previews).where(eq(previews.organizationId, organizationId)).for("update");
      const state: CollaboratorState = {
        counter: counter.value,
        collaborators: people.map(c => ({
          id: c.id, employeeNumber: c.employeeNumber, fullName: c.fullName,
          givenName: c.givenName, paternalSurname: c.paternalSurname, maternalSurname: c.maternalSurname, email: c.email,
          phone: c.phone, positionId: c.positionId, departmentId: c.departmentId, revision: c.revision,
          companies: linkRows.filter(l => l.collaboratorId === c.id).map(l => ({ companyId: l.companyId, active: l.active })),
        })),
        companies: companyRows.map(c => ({ id: c.id, name: c.name, code: c.code, active: c.active, color: c.color })),
        catalogs: catalogRows.map(c => ({ id: c.id, kind: c.kind, name: c.name, active: c.active })),
        previews: previewRows.map(p => ({ ...p.payload, hash: p.hash, actorId: p.actorId, organizationId, baseHash: p.baseHash, expiresAt: p.expiresAt.toISOString(), ...(p.summary ? { summary: p.summary } : {}) })),
      };
      const before = structuredClone(state);
      const result = await work(state);
      if (state.counter !== before.counter) await tx.update(counters).set({ value: state.counter }).where(eq(counters.organizationId, organizationId));
      for (const entry of state.catalogs) {
        if (!before.catalogs.some(c => c.id === entry.id)) await tx.insert(catalogs).values({ ...entry, organizationId });
      }
      for (const company of state.companies) {
        const previous = before.companies.find(c => c.id === company.id);
        if (!previous) await tx.insert(companies).values({ ...company, organizationId });
        else if (JSON.stringify(previous) !== JSON.stringify(company)) {
          await tx.update(companies).set({ code: company.code, name: company.name, active: company.active, color: company.color ?? null, updatedAt: new Date() })
            .where(and(eq(companies.organizationId, organizationId), eq(companies.id, company.id)));
        }
      }
      for (const removed of before.companies) {
        if (!state.companies.some(company => company.id === removed.id)) {
          await tx.delete(companies).where(and(eq(companies.organizationId, organizationId), eq(companies.id, removed.id)));
        }
      }
      for (const removed of before.catalogs) {
        if (!state.catalogs.some(catalog => catalog.id === removed.id)) {
          await tx.delete(catalogs).where(and(eq(catalogs.organizationId, organizationId), eq(catalogs.id, removed.id)));
        }
      }
      for (const person of state.collaborators) {
        const previous = before.collaborators.find(c => c.id === person.id);
        if (previous && person.revision === previous.revision) continue;
        const { companies: companyLinks, ...record } = person;
        if (previous) {
          await tx.update(collaborators).set({ ...record, updatedAt: new Date() }).where(and(eq(collaborators.organizationId, organizationId), eq(collaborators.id, person.id)));
        } else await tx.insert(collaborators).values({ ...record, organizationId });
        for (const link of companyLinks) {
          await tx.insert(links).values({ ...link, organizationId, collaboratorId: person.id }).onConflictDoUpdate({
            target: [links.organizationId, links.collaboratorId, links.companyId], set: { active: link.active, updatedAt: new Date() },
          });
        }
      }
      for (const preview of state.previews) {
        const old = before.previews.find(p => p.id === preview.id);
        if (!old) {
          const { actorId, baseHash, organizationId: org, ...payload } = preview;
          await tx.insert(previews).values({ id: preview.id, organizationId: org, actorId, baseHash, hash: preview.hash, payload, expiresAt: new Date(preview.expiresAt) });
        } else if (!old.summary && preview.summary) {
          await tx.update(previews).set({ summary: preview.summary }).where(and(eq(previews.organizationId, organizationId), eq(previews.id, preview.id)));
        }
      }
      for (const old of before.previews) {
        if (!state.previews.some(p => p.id === old.id) && !old.summary) await tx.delete(previews).where(and(eq(previews.organizationId, organizationId), eq(previews.id, old.id)));
      }
      return result;
    }),
  };
}
export const collaboratorRepository: CollaboratorRepository = {
  async transaction(organizationId, work) {
    const { db } = await import("@/db/client");
    return createDatabaseCollaboratorRepository(db).transaction(organizationId, work);
  },
};
