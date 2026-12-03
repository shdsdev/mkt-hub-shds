import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { enqueueGeneration, previewGeneration } from "./generation";
import { saveTemplateDraft, publishTemplate } from "./templates";

const url = process.env.SIGNATURES_TEST_DATABASE_URL;
const companyId = randomUUID();
const scene = (backgroundAssetId: string, fontAssetId: string) => ({
  width: 400,
  height: 100,
  backgroundAssetId,
  fields: [{ id: "name", key: "fullName" as const, required: true, x: 20, y: 20, width: 200, height: 30, fontAssetId, fontSize: 18, color: "#FFFFFF", align: "left" as const }],
});

describe.skipIf(!url)("Task 5 actual Postgres generation persistence", () => {
  it("creates one job and item set, freezes collaborator data, and deduplicates concurrent confirmation", async () => {
    const sql = postgres(url!, { max: 8 });
    const organizationId = randomUUID();
    const userId = randomUUID();
    const collaboratorId = randomUUID();
    const backgroundId = randomUUID();
    const fontId = randomUUID();
    const scope = { organizationId, userId };
    try {
      await sql`insert into organizations (id, name) values (${organizationId}, 'Generation integration test')`;
      await sql`insert into auth.users (id, email) values (${userId}, ${`${userId}@example.invalid`})`;
      await sql`insert into users (id, organization_id, role, status) values (${userId}, ${organizationId}, 'ADMIN', 'active')`;
      await sql`insert into signature_companies (id, organization_id, code, name) values (${companyId}, ${organizationId}, 'GEN', 'Generation Company')`;
      await sql`insert into signature_assets (id, organization_id, storage_key, kind, sha256, mime, byte_size, filename, created_by)
        values (${backgroundId}, ${organizationId}, ${`${organizationId}/${backgroundId}.png`}, 'background', ${"2".repeat(64)}, 'image/png', 10, 'background.png', ${userId}),
          (${fontId}, ${organizationId}, ${`${organizationId}/${fontId}.ttf`}, 'font', ${"3".repeat(64)}, 'font/ttf', 10, 'font.ttf', ${userId})`;
      await sql`insert into signature_collaborators (id, organization_id, employee_number, full_name, email)
        values (${collaboratorId}, ${organizationId}, 'GEN-001', 'Generation Person', 'generation@example.invalid')`;
      await sql`insert into signature_collaborator_companies (organization_id, collaborator_id, company_id, active)
        values (${organizationId}, ${collaboratorId}, ${companyId}, true)`;
      const draft = await saveTemplateDraft(scope, { companyId, type: "signature", name: "Generation template", scene: scene(backgroundId, fontId) });
      const published = await publishTemplate(scope, draft.id);
      const request = { companyId, collaboratorIds: [collaboratorId], products: ["signature"] as const, deliveryMode: "manual" as const, channel: "email" as const, acknowledgedAutomaticEmail: false };
      const preview = await previewGeneration(scope, request);
      const [first, second] = await Promise.all([enqueueGeneration(scope, preview, request), enqueueGeneration(scope, preview, request)]);
      expect(first.jobId).toBe(second.jobId);
      const [job] = await sql`select snapshot, delivery_mode from signature_jobs where id = ${first.jobId}`;
      const [item] = await sql`select collaborator_id, template_version_id, snapshot from signature_job_items where job_id = ${first.jobId}`;
      expect(job.delivery_mode).toBe("manual");
      expect(job.snapshot.collaborators[0].fullName).toBe("Generation Person");
      expect(item.collaborator_id).toBe(collaboratorId);
      expect(item.template_version_id).toBe(published.id);
      expect(item.snapshot.type).toBe("signature");
      expect(item.snapshot.fullName).toBe("Generation Person");
    } finally {
      await sql.end();
    }
  });
});
