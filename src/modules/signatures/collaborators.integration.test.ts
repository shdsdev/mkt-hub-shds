import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createDatabaseCollaboratorRepository } from "./collaborator-repository";
import { createCollaboratorService } from "./collaborators";
import { createImportService } from "./imports";
import { createCompanyService } from "./companies";

// Never fall back to DATABASE_URL. Provision/apply migrations separately with
// explicit approval; this suite does not migrate or alter schema.
const url = process.env.SIGNATURES_TEST_DATABASE_URL;
async function fixture(work: (services: ReturnType<typeof servicesFor>, scope: { userId: string; organizationId: string }) => Promise<void>) {
  if (!url) throw new Error("Explicit disposable SIGNATURES_TEST_DATABASE_URL required");
  const sql = postgres(url, { max: 4 }), organizationId = randomUUID(), userId = randomUUID();
  try {
    await sql`insert into organizations (id,name) values (${organizationId}, 'Disposable signature collaborator tests')`;
    await sql`insert into auth.users (id) values (${userId})`;
    await sql`insert into users (id,organization_id,role,status) values (${userId},${organizationId},'ADMIN','active')`;
    await sql`insert into signature_companies (id,organization_id,code,name) values (${randomUUID()},${organizationId},'TEST','Synthetic Company')`;
    const scope = { userId, organizationId };
    await work(servicesFor(sql, scope), scope);
  } finally {
    // Only the random test organization is touched. Never truncate shared tables.
    await sql`delete from signature_import_previews where organization_id=${organizationId}`;
    await sql`delete from signature_collaborator_companies where organization_id=${organizationId}`;
    await sql`delete from signature_collaborators where organization_id=${organizationId}`;
    await sql`delete from signature_catalog_entries where organization_id=${organizationId}`;
    await sql`delete from signature_employee_counters where organization_id=${organizationId}`;
    await sql`delete from signature_companies where organization_id=${organizationId}`;
    await sql`delete from users where id=${userId}`;
    await sql`delete from auth.users where id=${userId}`;
    await sql`delete from organizations where id=${organizationId}`;
    await sql.end();
  }
}
function servicesFor(sql: postgres.Sql, scope: { userId: string; organizationId: string }) {
  const repository = createDatabaseCollaboratorRepository(drizzle(sql, { schema }));
  const collaborators = createCollaboratorService(repository, async () => scope);
  return { collaborators, companies: createCompanyService(repository, async () => scope), imports: createImportService(collaborators), restart: () => servicesFor(sql, scope) };
}
describe.skipIf(!url)("Task 3 actual Postgres concurrency and receipts (explicit disposable database)", () => {
  it("persists company colors across restarts and keeps uncolored companies neutral", async () => {
    await fixture(async (services, scope) => {
      const company = await services.companies.createCompany(scope, { code: "COLOR", name: "Colored Company", color: "#abc123" });
      let data = await services.restart().collaborators.getData(scope);
      expect(data.companies.find(entry => entry.id === company.id)?.color).toBe("#ABC123");
      expect(data.companies.find(entry => entry.code === "TEST")?.color).toBeNull();
      await services.restart().companies.updateCompanyColor(scope, company.id, "#123456");
      data = await services.restart().collaborators.getData(scope);
      expect(data.companies.find(entry => entry.id === company.id)?.color).toBe("#123456");
      await services.companies.updateCompanyColor(scope, company.id, null);
      data = await services.restart().collaborators.getData(scope);
      expect(data.companies.find(entry => entry.id === company.id)?.color).toBeNull();
    });
  });
  it("serializes automatic allocation and concurrent manual duplicates across repository instances", async () => {
    await fixture(async (s, scope) => {
      const data = await s.collaborators.getData(scope);
      const input = { fullName: "Synthetic Test", email: "test@example.invalid", companies: [{ companyId: data.companies[0].id, active: true }] };
      const result = await Promise.all([s.collaborators.createCollaborator(scope, input), s.restart().collaborators.createCollaborator(scope, input)]);
      expect(result.map(c => c.employeeNumber).sort()).toEqual(["EMP-000001", "EMP-000002"]);
      const duplicates = await Promise.allSettled([s.collaborators.createCollaborator(scope, { ...input, employeeNumber: "00012" }), s.restart().collaborators.createCollaborator(scope, { ...input, employeeNumber: "00012" })]);
      expect(duplicates.filter(r => r.status === "fulfilled")).toHaveLength(1);
    });
  });
  it("persists review across restarts and returns the same receipt for concurrent retries", async () => {
    await fixture(async (s, scope) => {
      const companyId = (await s.collaborators.getData(scope)).companies[0].id;
      const p = await s.imports.previewImport(scope, { filename: "people.csv", bytes: Buffer.from("numero,nombre,correo,puesto\n00012,José,jose@example.invalid,Director"), commonCompanyId: companyId });
      const summaries = await Promise.all([s.restart().imports.commitImport(scope, p.id, []), s.restart().imports.commitImport(scope, p.id, [])]);
      expect(summaries).toEqual([{ added: 1, updated: 0, skipped: 0 }, { added: 1, updated: 0, skipped: 0 }]);
      const data = await s.collaborators.getData(scope);
      expect(data.collaborators).toHaveLength(1); expect(data.catalogs).toHaveLength(1);
    });
  });
  it("does not overwrite stale data or leave partial catalog writes", async () => {
    await fixture(async (s, scope) => {
      const companyId = (await s.collaborators.getData(scope)).companies[0].id;
      const input = { fullName: "Before", email: "jose@example.invalid", employeeNumber: "00012", companies: [{ companyId, active: true }] };
      const first = await s.collaborators.createCollaborator(scope, input);
      const p = await s.imports.previewImport(scope, { filename: "people.csv", bytes: Buffer.from("numero,nombre,correo,puesto\n00012,Import,jose@example.invalid,Director"), commonCompanyId: companyId });
      await s.restart().collaborators.updateCollaborator(scope, first.id, { ...input, fullName: "Manual", expectedRevision: 1 });
      await expect(s.imports.commitImport(scope, p.id, [])).rejects.toThrow(/cambiado/);
      const data = await s.collaborators.getData(scope);
      expect(data.collaborators[0].fullName).toBe("Manual"); expect(data.catalogs).toHaveLength(0);
    });
  });
});
