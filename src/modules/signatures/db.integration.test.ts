import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { describe, expect, it } from "vitest";

// Never use the application DATABASE_URL. These tests expect migrations to have
// already been applied to an explicitly supplied disposable test database.
const testDatabaseUrl = process.env.SIGNATURES_TEST_DATABASE_URL;
const rollback = new Error("Rollback signature integration fixtures");

async function withFixtures(run: (tx: postgres.TransactionSql, organizationId: string, otherOrganizationId: string) => Promise<void>) {
  if (!testDatabaseUrl) throw new Error("SIGNATURES_TEST_DATABASE_URL is required");
  const client = postgres(testDatabaseUrl, { max: 1 });
  try {
    await client.begin(async (tx) => {
      const organizationId = randomUUID();
      const otherOrganizationId = randomUUID();
      await tx`insert into organizations (id, name) values
        (${organizationId}, 'Signature disposable test A'),
        (${otherOrganizationId}, 'Signature disposable test B')`;
      await run(tx, organizationId, otherOrganizationId);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    await client.end();
  }
}

describe.skipIf(!testDatabaseUrl)("signature database constraints (explicit disposable database only)", () => {
  it("enforces organization employee uniqueness and preserves leading zeros", async () => {
    await withFixtures(async (tx, organizationId, otherOrganizationId) => {
      await tx`insert into signature_collaborators (organization_id, employee_number, full_name, email)
        values (${organizationId}, '0007', 'Test Employee', 'test@example.invalid')`;
      await expect(tx.savepoint(async (sp) => {
        await sp`insert into signature_collaborators (organization_id, employee_number, full_name, email)
          values (${organizationId}, '0007', 'Duplicate Employee', 'duplicate@example.invalid')`;
      })).rejects.toMatchObject({ code: "23505" });
      await tx`insert into signature_collaborators (organization_id, employee_number, full_name, email)
        values (${otherOrganizationId}, '0007', 'Other Tenant', 'other@example.invalid')`;
      const [row] = await tx`select employee_number from signature_collaborators where organization_id = ${organizationId}`;
      expect(row.employee_number).toBe("0007");
      await expect(tx.savepoint(async (sp) => {
        await sp`insert into signature_collaborators (organization_id, employee_number, full_name, email)
          values (${organizationId}, '  ', 'Empty Number', 'empty@example.invalid')`;
      })).rejects.toMatchObject({ code: "23514" });
    });
  });

  it("rejects a link referencing another organization's collaborator or company", async () => {
    await withFixtures(async (tx, organizationId, otherOrganizationId) => {
      const [collaborator] = await tx`insert into signature_collaborators (organization_id, employee_number, full_name, email)
        values (${organizationId}, '001', 'Local Employee', 'local@example.invalid') returning id`;
      const [localCompany] = await tx`insert into signature_companies (organization_id, code, name)
        values (${organizationId}, 'LOCAL', 'Local Company') returning id`;
      const [otherCompany] = await tx`insert into signature_companies (organization_id, code, name)
        values (${otherOrganizationId}, 'OTHER', 'Other Company') returning id`;
      await expect(tx.savepoint(async (sp) => {
        await sp`insert into signature_collaborator_companies (organization_id, collaborator_id, company_id)
          values (${organizationId}, ${collaborator.id}, ${otherCompany.id})`;
      })).rejects.toMatchObject({ code: "23503" });
      await expect(tx.savepoint(async (sp) => {
        await sp`insert into signature_collaborator_companies (organization_id, collaborator_id, company_id)
          values (${otherOrganizationId}, ${collaborator.id}, ${otherCompany.id})`;
      })).rejects.toMatchObject({ code: "23503" });
      await tx`insert into signature_collaborator_companies (organization_id, collaborator_id, company_id)
        values (${organizationId}, ${collaborator.id}, ${localCompany.id})`;
    });
  });

  it("normalizes catalog uniqueness without conflating positions and departments", async () => {
    await withFixtures(async (tx, organizationId) => {
      await tx`insert into signature_catalog_entries (organization_id, kind, name)
        values (${organizationId}, 'position', '  Manager  ')`;
      await expect(tx.savepoint(async (sp) => {
        await sp`insert into signature_catalog_entries (organization_id, kind, name)
          values (${organizationId}, 'position', 'manager')`;
      })).rejects.toMatchObject({ code: "23505" });
      await tx`insert into signature_catalog_entries (organization_id, kind, name)
        values (${organizationId}, 'department', 'manager')`;
    });
  });

  it("rejects using a department as a position and a position as a department", async () => {
    await withFixtures(async (tx, organizationId) => {
      const [department] = await tx`insert into signature_catalog_entries (organization_id, kind, name)
        values (${organizationId}, 'department', 'Sales') returning id`;
      const [position] = await tx`insert into signature_catalog_entries (organization_id, kind, name)
        values (${organizationId}, 'position', 'Manager') returning id`;
      await expect(tx.savepoint(async (sp) => {
        await sp`insert into signature_collaborators (organization_id, employee_number, full_name, email, position_id)
          values (${organizationId}, 'A', 'Wrong Position', 'a@example.invalid', ${department.id})`;
      })).rejects.toMatchObject({ code: "23503" });
      await expect(tx.savepoint(async (sp) => {
        await sp`insert into signature_collaborators (organization_id, employee_number, full_name, email, department_id)
          values (${organizationId}, 'B', 'Wrong Department', 'b@example.invalid', ${position.id})`;
      })).rejects.toMatchObject({ code: "23503" });
    });
  });

  it("serializes concurrent inserts claiming the same employee number", async () => {
    const client = postgres(testDatabaseUrl!, { max: 2 });
    const organizationId = randomUUID();
    try {
      await client`insert into organizations (id, name) values (${organizationId}, 'Disposable concurrency test')`;
      const results = await Promise.allSettled([
        client`insert into signature_collaborators (organization_id, employee_number, full_name, email)
          values (${organizationId}, '007', 'First', 'first@example.invalid')`,
        client`insert into signature_collaborators (organization_id, employee_number, full_name, email)
          values (${organizationId}, '007', 'Second', 'second@example.invalid')`,
      ]);
      expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      const rejected = results.find((result) => result.status === "rejected");
      expect(rejected?.status === "rejected" ? rejected.reason : undefined).toMatchObject({ code: "23505" });
    } finally {
      await client`delete from signature_collaborators where organization_id = ${organizationId}`;
      await client`delete from organizations where id = ${organizationId}`;
      await client.end();
    }
  });

  it("protects immutable asset metadata and published template payloads", async () => {
    await withFixtures(async (tx, organizationId) => {
      const userId = randomUUID(), assetId = randomUUID();
      await tx`insert into auth.users (id, email) values (${userId}, ${`${userId}@example.invalid`})`;
      await tx`insert into users (id, organization_id, role, status) values (${userId}, ${organizationId}, 'ADMIN', 'active')`;
      await tx`insert into signature_assets (id, organization_id, storage_key, kind, sha256, mime, byte_size, filename, created_by)
        values (${assetId}, ${organizationId}, ${`${organizationId}/${assetId}.png`}, 'background',
        ${"0".repeat(64)}, 'image/png', 10, 'background.png', ${userId})`;
      await expect(tx.savepoint(async (sp) => {
        await sp`update signature_assets set filename = 'changed.png' where id = ${assetId}`;
      })).rejects.toMatchObject({ code: "23514" });
      await expect(tx.savepoint(async (sp) => {
        await sp`delete from signature_assets where id = ${assetId}`;
      })).rejects.toMatchObject({ code: "23514" });
      const [company] = await tx`insert into signature_companies (organization_id, code, name)
        values (${organizationId}, 'TEST', 'Test Company') returning id`;
      const [template] = await tx`insert into signature_templates (organization_id, company_id, type, name)
        values (${organizationId}, ${company.id}, 'signature', 'Signature') returning id`;
      const [version] = await tx`insert into signature_template_versions
        (organization_id, template_id, version, background_asset_id, definition, width, height, sha256, created_by)
        values (${organizationId}, ${template.id}, 1, ${assetId}, '{}', 400, 100, ${"1".repeat(64)}, ${userId}) returning id`;
      await tx`update signature_template_versions set status = 'published', published_at = now() where id = ${version.id}`;
      await expect(tx.savepoint(async (sp) => {
        await sp`update signature_template_versions set width = 800 where id = ${version.id}`;
      })).rejects.toMatchObject({ code: "23514" });
      await expect(tx.savepoint(async (sp) => {
        await sp`delete from signature_template_versions where id = ${version.id}`;
      })).rejects.toMatchObject({ code: "23514" });
      await tx`update signature_template_versions set status = 'archived' where id = ${version.id}`;
      await expect(tx.savepoint(async (sp) => {
        await sp`update signature_template_versions set status = 'draft' where id = ${version.id}`;
      })).rejects.toMatchObject({ code: "23514" });
    });
  });

  it("denies browser-role reads even when those roles have table grants", async () => {
    await withFixtures(async (tx, organizationId) => {
      await tx`insert into signature_companies (organization_id, code, name) values (${organizationId}, 'HIDDEN', 'Private')`;
      const roles = await tx`select rolname from pg_roles where rolname in ('anon', 'authenticated')`;
      expect(roles).toHaveLength(2);
      // This grant, like the fixtures, is rolled back at the end of withFixtures.
      await tx.unsafe("GRANT SELECT ON public.signature_companies TO anon, authenticated");
      for (const role of ["anon", "authenticated"]) {
        let roleApplied = false;
        try {
          await tx.savepoint(async (sp) => {
            await sp.unsafe(`SET LOCAL ROLE ${role}`);
            roleApplied = true;
            const rows = await sp`select id from public.signature_companies`;
            await sp.unsafe("RESET ROLE");
            expect(rows).toHaveLength(0);
          });
        } catch (error) {
          if (!roleApplied) throw error;
          expect(error).toMatchObject({ code: "42501" });
        }
      }
    });
  });
});
