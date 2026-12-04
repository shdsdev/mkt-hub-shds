import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { deletePublishedTemplateVersion, getTemplateEditorData, publishTemplate, saveTemplateDraft, updatePublishedTemplate } from "./templates";

const url = process.env.SIGNATURES_TEST_DATABASE_URL;

async function fixture(run: (scope: { userId: string; organizationId: string }, ids: { companyId: string; backgroundId: string; fontId: string }) => Promise<void>) {
  if (!url) throw new Error("Explicit disposable SIGNATURES_TEST_DATABASE_URL required");
  const sql = postgres(url, { max: 6 });
  const organizationId = randomUUID(), userId = randomUUID(), companyId = randomUUID(), backgroundId = randomUUID(), fontId = randomUUID();
  try {
    await sql`insert into organizations (id, name) values (${organizationId}, 'Template integration test')`;
    await sql`insert into auth.users (id, email) values (${userId}, ${`${userId}@example.invalid`})`;
    await sql`insert into users (id, organization_id, role, status) values (${userId}, ${organizationId}, 'ADMIN', 'active')`;
    await sql`insert into signature_companies (id, organization_id, code, name) values (${companyId}, ${organizationId}, 'TEST', 'Test Company')`;
    await sql`insert into signature_assets (id, organization_id, storage_key, kind, sha256, mime, byte_size, filename, created_by)
      values (${backgroundId}, ${organizationId}, ${`${organizationId}/${backgroundId}.png`}, 'background', ${"0".repeat(64)}, 'image/png', 10, 'background.png', ${userId}),
        (${fontId}, ${organizationId}, ${`${organizationId}/${fontId}.ttf`}, 'font', ${"1".repeat(64)}, 'font/ttf', 10, 'font.ttf', ${userId})`;
    await run({ userId, organizationId }, { companyId, backgroundId, fontId });
  } finally {
    // The harness destroys the disposable container after the suite. Do not
    // bypass the append-only publication triggers during fixture cleanup.
    await sql.end();
  }
}

const scene = (backgroundId: string, fontId: string) => ({
  width: 400, height: 100, backgroundAssetId: backgroundId,
  fields: [{ id: "name", key: "fullName" as const, required: true, x: 20, y: 20, width: 200, height: 30, fontAssetId: fontId, fontSize: 18, color: "#FFFFFF", align: "left" as const }],
});

describe.skipIf(!url)("Task 4 actual Postgres template persistence", () => {
  it("updates custom dimensions in one draft and retains earlier publication dimensions", async () => {
    await fixture(async (scope, ids) => {
      const input = { companyId: ids.companyId, type: "signature" as const, name: "Custom", scene: scene(ids.backgroundId, ids.fontId) };
      const original = await saveTemplateDraft(scope, input);
      const published = await publishTemplate(scope, original.id);
      const updated = await saveTemplateDraft(scope, { ...input, scene: { ...input.scene, width: 750, height: 180 } });
      expect(updated.id).toBe(original.id);
      const data = await getTemplateEditorData(scope);
      expect(data.templates?.filter(template => template.status === "draft")).toHaveLength(1);
      expect(data.templates?.find(template => template.id === updated.id)?.scene).toMatchObject({ width: 750, height: 180, fields: input.scene.fields });
      expect(data.templates?.find(template => template.id === published.id)?.scene).toMatchObject({ width: 400, height: 100 });
      const next = await publishTemplate(scope, updated.id);
      expect(next.scene).toMatchObject({ width: 750, height: 180 });
    });
  });
  it("persists a draft and publishes an immutable version", async () => {
    await fixture(async (scope, ids) => {
      const draft = await saveTemplateDraft(scope, { companyId: ids.companyId, type: "signature", name: "Firma", scene: scene(ids.backgroundId, ids.fontId) });
      const published = await publishTemplate(scope, draft.id);
      expect(published.status).toBe("published");
      expect(published.version).toBe(2);
    });
  });

  it("allows only one concurrent publication to win", async () => {
    await fixture(async (scope, ids) => {
      const first = await saveTemplateDraft(scope, { companyId: ids.companyId, type: "signature", name: "Firma", scene: scene(ids.backgroundId, ids.fontId) });
      const second = await saveTemplateDraft(scope, { companyId: ids.companyId, type: "signature", name: "Firma", scene: scene(ids.backgroundId, ids.fontId) });
      const results = await Promise.allSettled([publishTemplate(scope, first.id), publishTemplate(scope, second.id)]);
      expect(results.every(result => result.status === "fulfilled")).toBe(true);
      const check = postgres(url!, { max: 1 });
      const [row] = await check`select count(*)::int as count from signature_template_versions where organization_id = ${scope.organizationId} and status = 'published'`;
      await check.end();
      expect(row.count).toBe(1);
    });
  });

  it("updates a published template in place without creating another version", async () => {
    await fixture(async (scope, ids) => {
      const input = { companyId: ids.companyId, type: "signature" as const, name: "Firma", scene: scene(ids.backgroundId, ids.fontId) };
      const draft = await saveTemplateDraft(scope, input);
      const published = await publishTemplate(scope, draft.id);
      const updated = await updatePublishedTemplate(scope, published.id, {
        ...input,
        name: "Firma actualizada",
        scene: { ...input.scene, width: 500, height: 120 },
      });
      expect(updated.id).toBe(published.id);
      expect(updated.version).toBe(published.version);
      expect(updated.name).toBe("Firma actualizada");
      const data = await getTemplateEditorData(scope);
      expect(data.templates?.filter(item => item.status === "published")).toHaveLength(1);
      expect(data.templates?.find(item => item.id === published.id)?.scene).toMatchObject({ width: 500, height: 120 });
    });
  });

  it("blocks published updates while that version is generating and across organizations", async () => {
    await fixture(async (scope, ids) => {
      const input = { companyId: ids.companyId, type: "signature" as const, name: "Firma", scene: scene(ids.backgroundId, ids.fontId) };
      const draft = await saveTemplateDraft(scope, input);
      const published = await publishTemplate(scope, draft.id);
      await expect(updatePublishedTemplate({ ...scope, organizationId: randomUUID() }, published.id, input))
        .rejects.toThrow("La publicación no está disponible.");
      await expect(updatePublishedTemplate(scope, draft.id, input))
        .rejects.toThrow("Solo se pueden actualizar publicaciones.");

      const sql = postgres(url!, { max: 1 });
      try {
        const collaboratorId = randomUUID(), jobId = randomUUID();
        await sql`insert into signature_collaborators (id, organization_id, employee_number, full_name, email)
          values (${collaboratorId}, ${scope.organizationId}, 'BLOCK-1', 'Ana', 'ana@example.invalid')`;
        await sql`insert into signature_jobs (id, organization_id, company_id, created_by, snapshot, delivery_mode, channel)
          values (${jobId}, ${scope.organizationId}, ${ids.companyId}, ${scope.userId}, ${sql.json({})}, 'automatic', 'email')`;
        await sql`insert into signature_job_items (organization_id, job_id, collaborator_id, company_id, template_version_id, type, snapshot)
          values (${scope.organizationId}, ${jobId}, ${collaboratorId}, ${ids.companyId}, ${published.id}, 'signature', ${sql.json({})})`;
        await expect(updatePublishedTemplate(scope, published.id, input))
          .rejects.toThrow("No se puede actualizar la publicación mientras hay archivos generándose con esta versión.");
      } finally {
        await sql.end();
      }
    });
  });

  it("retires a published version and allows publishing the retained draft again", async () => {
    await fixture(async (scope, ids) => {
      const input = { companyId: ids.companyId, type: "signature" as const, name: "Firma", scene: scene(ids.backgroundId, ids.fontId) };
      const draft = await saveTemplateDraft(scope, input);
      const published = await publishTemplate(scope, draft.id);
      await deletePublishedTemplateVersion(scope, published.id);
      let data = await getTemplateEditorData(scope);
      expect(data.templates?.some(template => template.id === published.id)).toBe(false);
      expect(data.templates?.find(template => template.id === draft.id)?.status).toBe("draft");
      const next = await publishTemplate(scope, draft.id);
      data = await getTemplateEditorData(scope);
      expect(data.templates?.find(template => template.id === next.id)?.status).toBe("published");
      await expect(deletePublishedTemplateVersion(scope, draft.id)).rejects.toThrow("Solo se pueden eliminar publicaciones");
    });
  });

  it("preserves published and archived names when the same draft is renamed", async () => {
    await fixture(async (scope, ids) => {
      const input = { companyId: ids.companyId, type: "signature" as const, name: "Firma noviembre", scene: scene(ids.backgroundId, ids.fontId) };
      const first = await saveTemplateDraft(scope, input);
      const published = await publishTemplate(scope, first.id);
      const renamed = await saveTemplateDraft(scope, { ...input, name: "Firma diciembre" });
      expect(renamed.id).toBe(first.id);
      expect(renamed.name).toBe("Firma diciembre");
      let data = await getTemplateEditorData(scope);
      expect(data.templates?.find(template => template.id === published.id)?.name).toBe("Firma noviembre");
      const next = await publishTemplate(scope, renamed.id);
      data = await getTemplateEditorData(scope);
      expect(data.templates?.find(template => template.id === published.id)).toMatchObject({ name: "Firma noviembre", status: "archived" });
      expect(data.templates?.find(template => template.id === next.id)).toMatchObject({ name: "Firma diciembre", status: "published" });
    });
  });
});
