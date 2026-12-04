import { createHash } from "node:crypto";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { db as database } from "@/db/client";
import type { AdminScope } from "./asset-types";
import { validateScene } from "./scene";
import { buildNamedTemplateDefinition, readTemplateVersionName } from "./template-definition";
import type { FieldKey, RenderIssue, RenderResult, TemplateScene } from "./types";

export type TemplateProduct = "signature" | "profile";

export type TemplateDraftInput = {
  companyId: string;
  type: TemplateProduct;
  name: string;
  scene: unknown;
  sampleValues?: Partial<Record<FieldKey, string>>;
};

export type ValidatedTemplateDraft = Omit<TemplateDraftInput, "scene"> & {
  scene: TemplateScene;
};

export type TemplateValidation =
  | { ok: true; value: ValidatedTemplateDraft }
  | { ok: false; issues: RenderIssue[] };

export type TemplateDraft = ValidatedTemplateDraft & {
  id: string;
  version: number;
  status: "draft";
  createdAt: Date;
};

export type PublishedTemplateVersion = Omit<TemplateDraft, "status"> & {
  status: "published";
  version: number;
  publishedAt: Date;
  sha256: string;
};

export type TemplatePreviewService = {
  saveDraft(scope: AdminScope, input: TemplateDraftInput): Promise<TemplateDraft>;
  preview(scope: AdminScope, draftId: string, collaboratorId: string): Promise<RenderResult>;
  publish(scope: AdminScope, draftId: string): Promise<PublishedTemplateVersion>;
};

export type TemplateEditorData = {
  companies: { id: string; code: string; name: string; active: boolean }[];
  collaborators: {
    id: string;
    fullName: string;
    employeeNumber: string;
    email: string;
    phone: string | null;
    position: string | null;
    department: string | null;
  }[];
  assets: { id: string; kind: "background" | "font"; filename: string; mime: string }[];
  templates?: Array<{
    id: string;
    companyId: string;
    type: TemplateProduct;
    name: string;
    version: number;
    status: "draft" | "published" | "archived" | "deleted";
    scene: TemplateScene;
  }>;
};

export function canDeleteTemplateVersion(status: string): boolean {
  return status === "published";
}

const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type TemplateExecutor = Pick<typeof database, "select">;

export function defaultTemplateDimensions(type: TemplateProduct) {
  return type === "signature" ? { width: 400, height: 100 } : { width: 1080, height: 1080 };
}

function issue(code: RenderIssue["code"], message: string): RenderIssue {
  return { code, message };
}

function sampleOverflows(scene: TemplateScene, samples: Partial<Record<FieldKey, string>>): RenderIssue[] {
  return scene.fields.flatMap(field => {
    const value = samples[field.key];
    if (!value) return [];
    const estimatedCharacters = Math.max(1, Math.floor(field.width / Math.max(1, field.fontSize * 0.55)));
    return value.length > estimatedCharacters
      ? [issue("text_overflow", `El campo ${field.key} no tiene espacio suficiente para la vista previa.`)]
      : [];
  });
}

export function validateTemplateDraft(input: TemplateDraftInput): TemplateValidation {
  const issues: RenderIssue[] = [];
  if (!uuidLike.test(input.companyId)) issues.push(issue("invalid_scene", "La empresa no es válida."));
  if (!input.name.trim() || input.name.trim().length > 200) issues.push(issue("invalid_scene", "Indica un nombre de plantilla válido."));
  if (!input.scene || typeof input.scene !== "object") {
    issues.push(issue("invalid_scene", "La escena de la plantilla no es válida."));
    return { ok: false, issues };
  }
  const scene = validateScene(input.scene);
  if (!scene) {
    issues.push(issue("invalid_scene", "La escena contiene dimensiones, campos o posiciones inválidas."));
    const raw = input.scene as { backgroundAssetId?: unknown };
    if (!raw.backgroundAssetId) issues.push(issue("invalid_background", "Selecciona un fondo."));
    return { ok: false, issues };
  }
  if (!scene.backgroundAssetId) issues.push(issue("invalid_background", "Selecciona un fondo."));
  issues.push(...sampleOverflows(scene, input.sampleValues ?? {}));
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, value: { ...input, name: input.name.trim(), scene } };
}

export function hashTemplateScene(scene: TemplateScene): string {
  const canonical = (value: unknown): unknown =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, nested]) => [key, canonical(nested)]))
      : Array.isArray(value) ? value.map(canonical) : value;
  return createHash("sha256").update(JSON.stringify(canonical(scene))).digest("hex");
}

export function createTemplateService(dependencies: {
  saveDraft: TemplatePreviewService["saveDraft"];
  preview: TemplatePreviewService["preview"];
  publish: TemplatePreviewService["publish"];
}): TemplatePreviewService {
  return {
    async saveDraft(scope, input) {
      const result = validateTemplateDraft(input);
      if (!result.ok) throw new Error(result.issues.map(item => item.message).join(" "));
      return dependencies.saveDraft(scope, result.value);
    },
    preview: dependencies.preview,
    publish: dependencies.publish,
  };
}

export async function getTemplateEditorData(scope: AdminScope): Promise<TemplateEditorData> {
  const { db } = await import("@/db/client");
  const { signatureAssets, signatureCatalogEntries, signatureCompanies, signatureCollaborators, signatureTemplateVersions, signatureTemplates } = await import("./db");
  const [companies, collaborators, catalogs, assets, templates] = await Promise.all([
    db.select().from(signatureCompanies).where(eq(signatureCompanies.organizationId, scope.organizationId)),
    db.select({
      id: signatureCollaborators.id,
      fullName: signatureCollaborators.fullName,
      employeeNumber: signatureCollaborators.employeeNumber,
      email: signatureCollaborators.email,
      phone: signatureCollaborators.phone,
      positionId: signatureCollaborators.positionId,
      departmentId: signatureCollaborators.departmentId,
    })
      .from(signatureCollaborators).where(eq(signatureCollaborators.organizationId, scope.organizationId)),
    db.select({
      id: signatureCatalogEntries.id,
      name: signatureCatalogEntries.name,
      kind: signatureCatalogEntries.kind,
    }).from(signatureCatalogEntries).where(eq(signatureCatalogEntries.organizationId, scope.organizationId)),
    db.select({ id: signatureAssets.id, kind: signatureAssets.kind, filename: signatureAssets.filename, mime: signatureAssets.mime })
      .from(signatureAssets).where(eq(signatureAssets.organizationId, scope.organizationId)),
    db.select({
      id: signatureTemplateVersions.id,
      templateId: signatureTemplateVersions.templateId,
      companyId: signatureTemplates.companyId,
      type: signatureTemplates.type,
      name: signatureTemplates.name,
      version: signatureTemplateVersions.version,
      status: signatureTemplateVersions.status,
      scene: signatureTemplateVersions.definition,
    }).from(signatureTemplateVersions).innerJoin(signatureTemplates, and(
      eq(signatureTemplates.id, signatureTemplateVersions.templateId),
      eq(signatureTemplates.organizationId, scope.organizationId),
    )).where(eq(signatureTemplateVersions.organizationId, scope.organizationId)).orderBy(desc(signatureTemplateVersions.createdAt)),
  ]);
  const catalogName = (id: string | null, kind: "position" | "department") =>
    catalogs.find(entry => entry.id === id && entry.kind === kind)?.name ?? null;
  return {
    companies: companies.map(({ id, code, name, active }) => ({ id, code, name, active })),
    collaborators: collaborators.map(({ positionId, departmentId, ...collaborator }) => ({
      ...collaborator,
      position: catalogName(positionId, "position"),
      department: catalogName(departmentId, "department"),
    })),
    assets: assets.filter(asset => asset.kind === "background" || asset.kind === "font") as TemplateEditorData["assets"],
    templates: templates.filter(template => {
      if (template.status === "deleted") return false;
      if (template.status !== "draft") return true;
      const latestDraft = templates.find(candidate => candidate.templateId === template.templateId && candidate.status === "draft");
      return latestDraft?.id === template.id;
    }).map(template => ({
      ...template,
      name: readTemplateVersionName(template.scene, template.status, template.name),
      scene: validateScene(template.scene) ?? template.scene as unknown as TemplateScene,
    })),
  };
}

async function templateFor(executor: TemplateExecutor, scope: AdminScope, id: string) {
  const { signatureCompanies, signatureTemplateVersions, signatureTemplates } = await import("./db");
  const [row] = await executor.select({
    version: signatureTemplateVersions,
    template: signatureTemplates,
    company: signatureCompanies,
  }).from(signatureTemplateVersions)
    .innerJoin(signatureTemplates, and(
      eq(signatureTemplates.id, signatureTemplateVersions.templateId),
      eq(signatureTemplates.organizationId, scope.organizationId),
    ))
    .innerJoin(signatureCompanies, and(
      eq(signatureCompanies.id, signatureTemplates.companyId),
      eq(signatureCompanies.organizationId, scope.organizationId),
    ))
    .where(and(eq(signatureTemplateVersions.id, id), eq(signatureTemplateVersions.organizationId, scope.organizationId)))
    .limit(1);
  return row;
}

export async function saveTemplateDraft(scope: AdminScope, input: TemplateDraftInput): Promise<TemplateDraft> {
  const checked = validateTemplateDraft(input);
  if (!checked.ok) throw new Error(checked.issues.map(item => item.message).join(" "));
  const scene = checked.value.scene;
  const { db } = await import("@/db/client");
  const { signatureTemplateVersions, signatureTemplates } = await import("./db");
  return db.transaction(async tx => {
    async function removeOlderDrafts(templateId: string, keepId: string) {
      await tx.delete(signatureTemplateVersions).where(and(
        eq(signatureTemplateVersions.organizationId, scope.organizationId),
        eq(signatureTemplateVersions.templateId, templateId),
        eq(signatureTemplateVersions.status, "draft"),
        ne(signatureTemplateVersions.id, keepId),
      ));
    }
    let [template] = await tx.select().from(signatureTemplates).where(and(
      eq(signatureTemplates.organizationId, scope.organizationId),
      eq(signatureTemplates.companyId, input.companyId),
      eq(signatureTemplates.type, input.type),
    )).limit(1);
    if (!template) {
      [template] = await tx.insert(signatureTemplates).values({
        organizationId: scope.organizationId,
        companyId: input.companyId,
        type: input.type,
        name: input.name.trim(),
      }).returning();
    }
    await tx.update(signatureTemplates).set({ name: input.name.trim() }).where(and(
      eq(signatureTemplates.id, template.id),
      eq(signatureTemplates.organizationId, scope.organizationId),
    ));
    const [draft] = await tx.select({ id: signatureTemplateVersions.id, version: signatureTemplateVersions.version })
      .from(signatureTemplateVersions)
      .where(and(
        eq(signatureTemplateVersions.organizationId, scope.organizationId),
        eq(signatureTemplateVersions.templateId, template.id),
        eq(signatureTemplateVersions.status, "draft"),
      ))
      .orderBy(desc(signatureTemplateVersions.version)).limit(1);
    if (draft) {
      const [version] = await tx.update(signatureTemplateVersions).set({
        backgroundAssetId: scene.backgroundAssetId,
        definition: buildNamedTemplateDefinition(scene, checked.value.name),
        width: scene.width,
        height: scene.height,
        sha256: hashTemplateScene(scene),
        createdBy: scope.userId,
      }).where(and(
        eq(signatureTemplateVersions.id, draft.id),
        eq(signatureTemplateVersions.organizationId, scope.organizationId),
      )).returning();
      if (!version) throw new Error("No se pudo actualizar el borrador.");
      await removeOlderDrafts(template.id, version.id);
      return {
        id: version.id,
        version: version.version,
        companyId: template.companyId,
        type: template.type,
        name: input.name.trim(),
        scene,
        status: "draft",
        createdAt: version.createdAt,
      };
    }
    const [latest] = await tx.select({ version: signatureTemplateVersions.version })
      .from(signatureTemplateVersions)
      .where(and(eq(signatureTemplateVersions.organizationId, scope.organizationId), eq(signatureTemplateVersions.templateId, template.id)))
      .orderBy(desc(signatureTemplateVersions.version)).limit(1);
    const [version] = await tx.insert(signatureTemplateVersions).values({
      organizationId: scope.organizationId,
      templateId: template.id,
      version: (latest?.version ?? 0) + 1,
      status: "draft",
      backgroundAssetId: scene.backgroundAssetId,
      definition: buildNamedTemplateDefinition(scene, checked.value.name),
      width: scene.width,
      height: scene.height,
      sha256: hashTemplateScene(scene),
      createdBy: scope.userId,
    }).returning();
    if (!version) throw new Error("No se pudo guardar el borrador.");
    await removeOlderDrafts(template.id, version.id);
    return {
      id: version.id,
      version: version.version,
      companyId: template.companyId,
      type: template.type,
      name: checked.value.name,
      scene,
      status: "draft",
      createdAt: version.createdAt,
    };
  });
}

export async function previewTemplate(scope: AdminScope, draftId: string, collaboratorId: string): Promise<RenderResult> {
  const { db } = await import("@/db/client");
  const { readAsset } = await import("./assets");
  const { renderScene } = await import("./renderer");
  const { signatureCollaboratorCompanies, signatureCollaborators } = await import("./db");
  const row = await templateFor(db, scope, draftId);
  if (!row || row.version.status !== "draft") return { ok: false, issues: [issue("invalid_scene", "El borrador no está disponible.")] };
  const [person] = await db.select().from(signatureCollaborators).where(and(
    eq(signatureCollaborators.id, collaboratorId),
    eq(signatureCollaborators.organizationId, scope.organizationId),
  )).limit(1);
  const [link] = await db.select().from(signatureCollaboratorCompanies).where(and(
    eq(signatureCollaboratorCompanies.organizationId, scope.organizationId),
    eq(signatureCollaboratorCompanies.collaboratorId, collaboratorId),
    eq(signatureCollaboratorCompanies.companyId, row.template.companyId),
    eq(signatureCollaboratorCompanies.active, true),
  )).limit(1);
  if (!person || !link) return { ok: false, issues: [issue("invalid_scene", "El colaborador no pertenece a la empresa activa.")] };
  const scene = validateScene(row.version.definition);
  if (!scene) return { ok: false, issues: [issue("invalid_scene", "El borrador no contiene una escena válida.")] };
  const values = {
    employeeNumber: person.employeeNumber,
    fullName: person.fullName,
    position: "",
    department: "",
    email: person.email,
    phone: person.phone ?? "",
    companyName: row.company.name,
  };
  return renderScene(scene, values, async assetId => (await readAsset(scope, assetId)).bytes);
}

export async function publishTemplate(scope: AdminScope, draftId: string): Promise<PublishedTemplateVersion> {
  const { db } = await import("@/db/client");
  const { signatureTemplateVersions } = await import("./db");
  return db.transaction(async tx => {
    const row = await templateFor(tx, scope, draftId);
    if (!row || row.version.status !== "draft") throw new Error("El borrador no está disponible.");
    const scene = validateScene(row.version.definition);
    if (!scene) throw new Error("La escena del borrador no es válida.");
    const [latest] = await tx.select({ version: signatureTemplateVersions.version })
      .from(signatureTemplateVersions)
      .where(and(eq(signatureTemplateVersions.organizationId, scope.organizationId), eq(signatureTemplateVersions.templateId, row.template.id)))
      .orderBy(desc(signatureTemplateVersions.version)).limit(1);
    await tx.update(signatureTemplateVersions).set({ status: "archived" }).where(and(
      eq(signatureTemplateVersions.organizationId, scope.organizationId),
      eq(signatureTemplateVersions.templateId, row.template.id),
      eq(signatureTemplateVersions.status, "published"),
    ));
    const [version] = await tx.insert(signatureTemplateVersions).values({
      organizationId: scope.organizationId,
      templateId: row.template.id,
      version: (latest?.version ?? row.version.version) + 1,
      status: "published",
      backgroundAssetId: scene.backgroundAssetId,
      definition: buildNamedTemplateDefinition(scene, readTemplateVersionName(row.version.definition, "draft", row.template.name)),
      width: scene.width,
      height: scene.height,
      sha256: hashTemplateScene(scene),
      createdBy: scope.userId,
      publishedAt: new Date(),
    }).returning();
    if (!version) throw new Error("No se pudo publicar la plantilla.");
    return {
      id: version.id,
      companyId: row.template.companyId,
      type: row.template.type,
      name: readTemplateVersionName(version.definition, "published", row.template.name),
      scene,
      status: "published",
      version: version.version,
      publishedAt: version.publishedAt ?? new Date(),
      sha256: version.sha256,
      createdAt: version.createdAt,
    };
  });
}

export async function updatePublishedTemplate(
  scope: AdminScope,
  versionId: string,
  input: TemplateDraftInput,
): Promise<PublishedTemplateVersion> {
  const checked = validateTemplateDraft(input);
  if (!checked.ok) throw new Error(checked.issues.map(item => item.message).join(" "));
  const scene = checked.value.scene;
  const { db } = await import("@/db/client");
  const { signatureJobItems, signatureTemplateVersions, signatureTemplates } = await import("./db");
  return db.transaction(async tx => {
    const row = await templateFor(tx, scope, versionId);
    if (!row) throw new Error("La publicación no está disponible.");
    if (row.version.status !== "published") throw new Error("Solo se pueden actualizar publicaciones.");
    if (row.template.companyId !== input.companyId || row.template.type !== input.type) {
      throw new Error("La empresa o el producto no coinciden con la publicación.");
    }
    const [active] = await tx.select({ id: signatureJobItems.id }).from(signatureJobItems).where(and(
      eq(signatureJobItems.organizationId, scope.organizationId),
      eq(signatureJobItems.templateVersionId, versionId),
      inArray(signatureJobItems.generationStatus, ["pending", "processing"]),
    )).limit(1);
    if (active) {
      throw new Error("No se puede actualizar la publicación mientras hay archivos generándose con esta versión.");
    }
    await tx.execute(sql`select set_config('app.signature_template_override', 'on', true)`);
    await tx.update(signatureTemplates).set({
      name: checked.value.name,
      updatedAt: new Date(),
    }).where(and(
      eq(signatureTemplates.id, row.template.id),
      eq(signatureTemplates.organizationId, scope.organizationId),
    ));
    const [version] = await tx.update(signatureTemplateVersions).set({
      backgroundAssetId: scene.backgroundAssetId,
      definition: buildNamedTemplateDefinition(scene, checked.value.name),
      width: scene.width,
      height: scene.height,
      sha256: hashTemplateScene(scene),
      publishedAt: new Date(),
    }).where(and(
      eq(signatureTemplateVersions.id, versionId),
      eq(signatureTemplateVersions.organizationId, scope.organizationId),
      eq(signatureTemplateVersions.status, "published"),
    )).returning();
    if (!version) throw new Error("No se pudo actualizar la publicación.");
    return {
      id: version.id,
      companyId: row.template.companyId,
      type: row.template.type,
      name: checked.value.name,
      scene,
      status: "published",
      version: version.version,
      publishedAt: version.publishedAt ?? new Date(),
      sha256: version.sha256,
      createdAt: version.createdAt,
    };
  });
}

export async function deletePublishedTemplateVersion(scope: AdminScope, versionId: string): Promise<void> {
  const { db } = await import("@/db/client");
  const { signatureTemplateVersions } = await import("./db");
  const [version] = await db.select({
    id: signatureTemplateVersions.id,
    status: signatureTemplateVersions.status,
  }).from(signatureTemplateVersions).where(and(
    eq(signatureTemplateVersions.organizationId, scope.organizationId),
    eq(signatureTemplateVersions.id, versionId),
  )).limit(1);
  if (!version) throw new Error("La publicación no está disponible.");
  if (!canDeleteTemplateVersion(version.status)) throw new Error("Solo se pueden eliminar publicaciones.");
  const [retired] = await db.update(signatureTemplateVersions).set({ status: "deleted" }).where(and(
    eq(signatureTemplateVersions.organizationId, scope.organizationId),
    eq(signatureTemplateVersions.id, versionId),
    eq(signatureTemplateVersions.status, "published"),
  )).returning({ id: signatureTemplateVersions.id });
  if (!retired) throw new Error("La publicación no está disponible.");
}
