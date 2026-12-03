import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "./db";
import { bootstrapSignatureOrganization } from "./bootstrap";

const boundary = vi.hoisted(() => {
  const rows = new Map<string, Record<string, unknown>>();
  const insert = vi.fn((table: unknown) => ({
    values: (input: Record<string, unknown> | Record<string, unknown>[]) => ({
      onConflictDoNothing: async () => {
        for (const row of Array.isArray(input) ? input : [input]) {
          const key = `${String((table as { organizationId: unknown }).organizationId)}:${row.organizationId}:${row.code ?? "settings"}`;
          if (!rows.has(key)) rows.set(key, row);
        }
      },
    }),
  }));
  return { rows, insert };
});

vi.mock("@/db/client", () => ({
  db: { transaction: async (callback: (tx: { insert: typeof boundary.insert }) => Promise<void>) => callback({ insert: boundary.insert }) },
}));

describe("signature organization bootstrap", () => {
  beforeEach(() => {
    boundary.rows.clear();
    boundary.insert.mockClear();
  });

  it("provisions the approved companies and manual/email defaults idempotently per organization", async () => {
    const scope = { userId: "admin", organizationId: "org-one" };
    await bootstrapSignatureOrganization(scope);
    await bootstrapSignatureOrganization(scope);
    expect([...boundary.rows.values()].filter((row) => row.code)).toEqual([
      expect.objectContaining({ organizationId: "org-one", code: "SHADES", name: "Shades de México", active: true }),
      expect.objectContaining({ organizationId: "org-one", code: "BMIGHTY", name: "BMighty", active: true }),
      expect.objectContaining({ organizationId: "org-one", code: "DRAPERY", name: "Shades Drapery", active: true }),
    ]);
    expect([...boundary.rows.values()].find((row) => !row.code)).toMatchObject({
      organizationId: "org-one", defaultDeliveryMode: "manual", defaultChannel: "email",
    });
    await bootstrapSignatureOrganization({ ...scope, organizationId: "org-two" });
    expect(boundary.rows.size).toBe(8);
  });

  it("does not overwrite company edits or organization delivery preferences", async () => {
    const scope = { userId: "admin", organizationId: "org-one" };
    await bootstrapSignatureOrganization(scope);
    const company = [...boundary.rows.values()].find((row) => row.code === "SHADES")!;
    const settings = [...boundary.rows.values()].find((row) => !row.code)!;
    company.name = "Administrator's company name";
    company.active = false;
    settings.defaultDeliveryMode = "automatic";
    settings.defaultChannel = "whatsapp";
    await bootstrapSignatureOrganization(scope);
    expect([...boundary.rows.values()].find((row) => row.code === "SHADES")).toMatchObject({
      name: "Administrator's company name", active: false,
    });
    expect([...boundary.rows.values()].find((row) => !row.code)).toMatchObject({
      defaultDeliveryMode: "automatic", defaultChannel: "whatsapp",
    });
  });
});

describe("signature schema metadata", () => {
  it("enables RLS on every organization-owned table", () => {
    const tables = Object.values(schema.signaturesTables);
    expect(tables).toHaveLength(13);
    for (const table of tables) {
      const config = getTableConfig(table);
      expect(config.enableRLS, config.name).toBe(true);
      expect(config.columns.some((column) => column.name === "organization_id")).toBe(true);
    }
  });

  it("enforces tenant/employee uniqueness and nonempty employee numbers", () => {
    const config = getTableConfig(schema.signatureCollaborators);
    expect(config.uniqueConstraints.some((key) =>
      key.columns.map((column) => column.name).join(",") === "organization_id,employee_number",
    )).toBe(true);
    expect(config.checks.some((constraint) => constraint.name === "signature_collaborators_employee_number_nonempty")).toBe(true);
  });

  it("uses organization-scoped composite foreign keys for owned relationships", () => {
    const owned = new Set(Object.values(schema.signaturesTables));
    let relationships = 0;
    for (const table of owned) {
      for (const fk of getTableConfig(table).foreignKeys) {
        const reference = fk.reference();
        if (!owned.has(reference.foreignTable as typeof table)) continue;
        relationships++;
        expect(reference.columns[0].name).toBe("organization_id");
        expect(reference.foreignColumns[0].name).toBe("organization_id");
        expect(reference.columns.length).toBeGreaterThanOrEqual(2);
      }
    }
    expect(relationships).toBeGreaterThanOrEqual(12);
  });

  it("has immutable version identity and claim indexes", () => {
    const versions = getTableConfig(schema.signatureTemplateVersions);
    expect(versions.uniqueConstraints.some((key) =>
      key.columns.map((column) => column.name).join(",") === "organization_id,template_id,version",
    )).toBe(true);
    expect(versions.indexes.some((entry) =>
      entry.config.name === "signature_versions_one_published_unique" && entry.config.unique && entry.config.where,
    )).toBe(true);
    const jobs = getTableConfig(schema.signatureJobs);
    expect(jobs.indexes.some((entry) => entry.config.name === "signature_jobs_claim_idx")).toBe(true);
    expect(jobs.columns.map((column) => column.name)).toEqual(expect.arrayContaining(["claim_token", "lease_expires_at", "attempts", "snapshot"]));
    expect(getTableConfig(schema.signatureAssets).columns.map((column) => column.name)).toEqual([
      "id", "organization_id", "storage_key", "kind", "sha256", "mime", "byte_size", "filename", "version", "created_by", "created_at",
    ]);
  });
});
