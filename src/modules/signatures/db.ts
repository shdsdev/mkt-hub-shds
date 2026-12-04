import { sql } from "drizzle-orm";
import {
  boolean, check, foreignKey, index, integer, jsonb, pgEnum, pgTable,
  text, timestamp, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { organizations, users } from "@/modules/users/db";

export const signatureProductType = pgEnum("signature_product_type", ["signature", "profile"]);
export const signatureCatalogKind = pgEnum("signature_catalog_kind", ["position", "department"]);
export const signatureAssetKind = pgEnum("signature_asset_kind", ["background", "font", "artifact"]);
export const signatureVersionStatus = pgEnum("signature_version_status", ["draft", "published", "archived", "deleted"]);
export const signatureGenerationStatus = pgEnum("signature_generation_status", ["pending", "processing", "completed", "failed", "cancelled", "held"]);
export const signatureDeliveryStatus = pgEnum("signature_delivery_status", ["pending", "processing", "submitted", "delivered", "failed", "held", "cancelled"]);
export const signatureDeliveryMode = pgEnum("signature_delivery_mode", ["manual", "automatic"]);
export const signatureChannel = pgEnum("signature_channel", ["email", "whatsapp"]);
export const signatureDeliveryEvent = pgEnum("signature_delivery_event", ["email", "download", "chat_opened"]);
export const externalRequestStatus = pgEnum("signature_external_request_status", ["pending_confirmation", "submitted", "in_review", "partially_approved", "ready_to_generate", "generating", "generated", "rejected", "completed"]);
export const externalRequestLineStatus = pgEnum("signature_external_request_line_status", ["pending", "correction_required", "approved", "rejected", "generating", "generated", "failed"]);
export const externalRequestProduct = pgEnum("signature_external_request_product", ["signature", "profile"]);
export const externalRequestDeliveryDestination = pgEnum("signature_external_request_delivery_destination", ["requester", "collaborators", "both"]);

const identity = () => uuid("id").primaryKey().defaultRandom();
const organization = () => uuid("organization_id").notNull().references(() => organizations.id);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const snapshot = () => jsonb("snapshot").$type<Record<string, unknown>>().notNull();

export const signatureCompanies = pgTable("signature_companies", {
  id: identity(),
  organizationId: organization(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  color: text("color"),
  active: boolean("active").notNull().default(true),
  emailSubject: text("email_subject").notNull().default("Your corporate signature"),
  emailBody: text("email_body").notNull().default("Your corporate files are attached."),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique("signature_companies_org_id_unique").on(t.organizationId, t.id),
  unique("signature_companies_org_code_unique").on(t.organizationId, t.code),
  check("signature_companies_code_nonempty", sql`length(btrim(${t.code})) > 0`),
  check("signature_companies_name_nonempty", sql`length(btrim(${t.name})) > 0`),
  check("signature_companies_color_hex", sql`${t.color} IS NULL OR ${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),
]).enableRLS();

export const signatureCatalogEntries = pgTable("signature_catalog_entries", {
  id: identity(),
  organizationId: organization(),
  kind: signatureCatalogKind("kind").notNull(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull().generatedAlwaysAs(sql`lower(btrim(name))`),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique("signature_catalog_org_id_unique").on(t.organizationId, t.id),
  unique("signature_catalog_org_kind_id_unique").on(t.organizationId, t.kind, t.id),
  unique("signature_catalog_org_kind_name_unique").on(t.organizationId, t.kind, t.normalizedName),
  check("signature_catalog_name_nonempty", sql`length(btrim(${t.name})) > 0`),
]).enableRLS();

export const signatureCollaborators = pgTable("signature_collaborators", {
  id: identity(),
  organizationId: organization(),
  employeeNumber: text("employee_number").notNull(),
  fullName: text("full_name").notNull(),
  givenName: text("given_name"),
  paternalSurname: text("paternal_surname"),
  maternalSurname: text("maternal_surname"),
  email: text("email").notNull(),
  phone: text("phone"),
  positionId: uuid("position_id"),
  departmentId: uuid("department_id"),
  positionKind: signatureCatalogKind("position_kind").notNull().generatedAlwaysAs(sql`'position'::signature_catalog_kind`),
  departmentKind: signatureCatalogKind("department_kind").notNull().generatedAlwaysAs(sql`'department'::signature_catalog_kind`),
  revision: integer("revision").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique("signature_collaborators_org_id_unique").on(t.organizationId, t.id),
  unique("signature_collaborators_org_employee_unique").on(t.organizationId, t.employeeNumber),
  check("signature_collaborators_employee_number_nonempty", sql`length(btrim(${t.employeeNumber})) > 0`),
  check("signature_collaborators_employee_number_trimmed", sql`${t.employeeNumber} = btrim(${t.employeeNumber})`),
  check("signature_collaborators_name_nonempty", sql`length(btrim(${t.fullName})) > 0`),
  check("signature_collaborators_email_nonempty", sql`length(btrim(${t.email})) > 0`),
  check("signature_collaborators_revision_positive", sql`${t.revision} > 0`),
  foreignKey({ columns: [t.organizationId, t.positionKind, t.positionId], foreignColumns: [signatureCatalogEntries.organizationId, signatureCatalogEntries.kind, signatureCatalogEntries.id], name: "signature_collaborators_position_fk" }),
  foreignKey({ columns: [t.organizationId, t.departmentKind, t.departmentId], foreignColumns: [signatureCatalogEntries.organizationId, signatureCatalogEntries.kind, signatureCatalogEntries.id], name: "signature_collaborators_department_fk" }),
  index("signature_collaborators_org_email_idx").on(t.organizationId, t.email),
]).enableRLS();

export const signatureCollaboratorCompanies = pgTable("signature_collaborator_companies", {
  id: identity(),
  organizationId: organization(),
  collaboratorId: uuid("collaborator_id").notNull(),
  companyId: uuid("company_id").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique("signature_links_org_id_unique").on(t.organizationId, t.id),
  unique("signature_links_org_collaborator_company_unique").on(t.organizationId, t.collaboratorId, t.companyId),
  foreignKey({ columns: [t.organizationId, t.collaboratorId], foreignColumns: [signatureCollaborators.organizationId, signatureCollaborators.id], name: "signature_links_collaborator_fk" }),
  foreignKey({ columns: [t.organizationId, t.companyId], foreignColumns: [signatureCompanies.organizationId, signatureCompanies.id], name: "signature_links_company_fk" }),
  index("signature_links_active_company_idx").on(t.organizationId, t.companyId, t.collaboratorId).where(sql`${t.active} = true`),
]).enableRLS();

export const signatureCollaboratorCompanyProfiles = pgTable("signature_collaborator_company_profiles", {
  id: identity(),
  organizationId: organization(),
  collaboratorId: uuid("collaborator_id").notNull(),
  companyId: uuid("company_id").notNull(),
  email: text("email").notNull(),
  phone: text("phone"),
  extension: text("extension"),
  positionId: uuid("position_id"),
  departmentId: uuid("department_id"),
  positionKind: signatureCatalogKind("position_kind").notNull().generatedAlwaysAs(sql`'position'::signature_catalog_kind`),
  departmentKind: signatureCatalogKind("department_kind").notNull().generatedAlwaysAs(sql`'department'::signature_catalog_kind`),
  revision: integer("revision").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique("signature_company_profiles_org_id_unique").on(t.organizationId, t.id),
  unique("signature_company_profiles_collaborator_company_unique").on(t.organizationId, t.collaboratorId, t.companyId),
  foreignKey({ columns: [t.organizationId, t.collaboratorId], foreignColumns: [signatureCollaborators.organizationId, signatureCollaborators.id], name: "signature_company_profiles_collaborator_fk" }),
  foreignKey({ columns: [t.organizationId, t.companyId], foreignColumns: [signatureCompanies.organizationId, signatureCompanies.id], name: "signature_company_profiles_company_fk" }),
  foreignKey({ columns: [t.organizationId, t.positionKind, t.positionId], foreignColumns: [signatureCatalogEntries.organizationId, signatureCatalogEntries.kind, signatureCatalogEntries.id], name: "signature_company_profiles_position_fk" }),
  foreignKey({ columns: [t.organizationId, t.departmentKind, t.departmentId], foreignColumns: [signatureCatalogEntries.organizationId, signatureCatalogEntries.kind, signatureCatalogEntries.id], name: "signature_company_profiles_department_fk" }),
  index("signature_company_profiles_email_idx").on(t.organizationId, t.email),
]).enableRLS();

export const signatureAssets = pgTable("signature_assets", {
  id: identity(),
  organizationId: organization(),
  storageKey: text("storage_key").notNull().unique(),
  kind: signatureAssetKind("kind").notNull(),
  sha256: text("sha256").notNull(),
  mime: text("mime").notNull(),
  byteSize: integer("byte_size").notNull(),
  filename: text("filename").notNull(),
  version: integer("version").notNull().default(1),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  unique("signature_assets_org_id_unique").on(t.organizationId, t.id),
  check("signature_assets_size_nonnegative", sql`${t.byteSize} >= 0`),
  check("signature_assets_version_positive", sql`${t.version} > 0`),
]).enableRLS();

export const signatureTemplates = pgTable("signature_templates", {
  id: identity(),
  organizationId: organization(),
  companyId: uuid("company_id").notNull(),
  type: signatureProductType("type").notNull(),
  name: text("name").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique("signature_templates_org_id_unique").on(t.organizationId, t.id),
  unique("signature_templates_company_type_unique").on(t.organizationId, t.companyId, t.type),
  foreignKey({ columns: [t.organizationId, t.companyId], foreignColumns: [signatureCompanies.organizationId, signatureCompanies.id], name: "signature_templates_company_fk" }),
]).enableRLS();

// Publication is append-only. A migration must guard published payloads from UPDATE/DELETE;
// retaining exact asset IDs and JSON here preserves historical render inputs.
export const signatureTemplateVersions = pgTable("signature_template_versions", {
  id: identity(),
  organizationId: organization(),
  templateId: uuid("template_id").notNull(),
  version: integer("version").notNull(),
  status: signatureVersionStatus("status").notNull().default("draft"),
  backgroundAssetId: uuid("background_asset_id").notNull(),
  definition: jsonb("definition").$type<Record<string, unknown>>().notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  sha256: text("sha256").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (t) => [
  unique("signature_versions_org_id_unique").on(t.organizationId, t.id),
  unique("signature_versions_template_version_unique").on(t.organizationId, t.templateId, t.version),
  unique("signature_versions_org_template_id_unique").on(t.organizationId, t.templateId, t.id),
  uniqueIndex("signature_versions_one_published_unique").on(t.templateId).where(sql`${t.status} = 'published'`),
  index("signature_versions_template_status_idx").on(t.organizationId, t.templateId, t.status),
  check("signature_versions_positive_dimensions", sql`${t.width} > 0 AND ${t.height} > 0 AND ${t.version} > 0`),
  check("signature_versions_published_date", sql`${t.status} <> 'published' OR ${t.publishedAt} IS NOT NULL`),
  foreignKey({ columns: [t.organizationId, t.templateId], foreignColumns: [signatureTemplates.organizationId, signatureTemplates.id], name: "signature_versions_template_fk" }),
  foreignKey({ columns: [t.organizationId, t.backgroundAssetId], foreignColumns: [signatureAssets.organizationId, signatureAssets.id], name: "signature_versions_background_fk" }),
]).enableRLS();

export const signatureJobs = pgTable("signature_jobs", {
  id: identity(),
  organizationId: organization(),
  companyId: uuid("company_id").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  generationStatus: signatureGenerationStatus("generation_status").notNull().default("pending"),
  deliveryStatus: signatureDeliveryStatus("delivery_status").notNull().default("pending"),
  deliveryMode: signatureDeliveryMode("delivery_mode").notNull().default("manual"),
  channel: signatureChannel("channel").notNull().default("email"),
  snapshot: snapshot(),
  claimToken: uuid("claim_token"),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
  attempts: integer("attempts").notNull().default(0),
  availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
  lastError: text("last_error"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (t) => [
  unique("signature_jobs_org_id_unique").on(t.organizationId, t.id),
  foreignKey({ columns: [t.organizationId, t.companyId], foreignColumns: [signatureCompanies.organizationId, signatureCompanies.id], name: "signature_jobs_company_fk" }),
  index("signature_jobs_claim_idx").on(t.generationStatus, t.availableAt, t.leaseExpiresAt),
  index("signature_jobs_org_created_idx").on(t.organizationId, t.createdAt),
  check("signature_jobs_attempts_nonnegative", sql`${t.attempts} >= 0`),
  check("signature_jobs_automatic_email_only", sql`${t.deliveryMode} <> 'automatic' OR ${t.channel} = 'email'`),
]).enableRLS();

export const signatureJobItems = pgTable("signature_job_items", {
  id: identity(),
  organizationId: organization(),
  jobId: uuid("job_id").notNull(),
  collaboratorId: uuid("collaborator_id").notNull(),
  companyId: uuid("company_id").notNull(),
  templateVersionId: uuid("template_version_id").notNull(),
  type: signatureProductType("type").notNull(),
  artifactAssetId: uuid("artifact_asset_id"),
  generationStatus: signatureGenerationStatus("generation_status").notNull().default("pending"),
  snapshot: snapshot(),
  attempts: integer("attempts").notNull().default(0),
  claimToken: uuid("claim_token"),
  leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
  lastError: text("last_error"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (t) => [
  unique("signature_items_org_id_unique").on(t.organizationId, t.id),
  unique("signature_items_job_collaborator_type_unique").on(t.organizationId, t.jobId, t.collaboratorId, t.type),
  foreignKey({ columns: [t.organizationId, t.jobId], foreignColumns: [signatureJobs.organizationId, signatureJobs.id], name: "signature_items_job_fk" }),
  foreignKey({ columns: [t.organizationId, t.collaboratorId], foreignColumns: [signatureCollaborators.organizationId, signatureCollaborators.id], name: "signature_items_collaborator_fk" }),
  foreignKey({ columns: [t.organizationId, t.companyId], foreignColumns: [signatureCompanies.organizationId, signatureCompanies.id], name: "signature_items_company_fk" }),
  foreignKey({ columns: [t.organizationId, t.templateVersionId], foreignColumns: [signatureTemplateVersions.organizationId, signatureTemplateVersions.id], name: "signature_items_version_fk" }),
  foreignKey({ columns: [t.organizationId, t.artifactAssetId], foreignColumns: [signatureAssets.organizationId, signatureAssets.id], name: "signature_items_artifact_fk" }),
  index("signature_items_claim_idx").on(t.generationStatus, t.leaseExpiresAt),
  check("signature_items_attempts_nonnegative", sql`${t.attempts} >= 0`),
]).enableRLS();

export const signatureDeliveries = pgTable("signature_deliveries", {
  id: identity(),
  organizationId: organization(),
  jobId: uuid("job_id").notNull(),
  collaboratorId: uuid("collaborator_id").notNull(),
  companyId: uuid("company_id").notNull(),
  event: signatureDeliveryEvent("event").notNull().default("email"),
  channel: signatureChannel("channel").notNull().default("email"),
  status: signatureDeliveryStatus("status").notNull().default("pending"),
  recipient: text("recipient").notNull(),
  snapshot: snapshot(),
  attempt: integer("attempt").notNull().default(1),
  providerMessageId: text("provider_message_id"),
  idempotencyKey: uuid("idempotency_key").notNull().defaultRandom().unique(),
  lastError: text("last_error"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
}, (t) => [
  unique("signature_deliveries_org_id_unique").on(t.organizationId, t.id),
  foreignKey({ columns: [t.organizationId, t.jobId], foreignColumns: [signatureJobs.organizationId, signatureJobs.id], name: "signature_deliveries_job_fk" }),
  foreignKey({ columns: [t.organizationId, t.collaboratorId], foreignColumns: [signatureCollaborators.organizationId, signatureCollaborators.id], name: "signature_deliveries_collaborator_fk" }),
  foreignKey({ columns: [t.organizationId, t.companyId], foreignColumns: [signatureCompanies.organizationId, signatureCompanies.id], name: "signature_deliveries_company_fk" }),
  index("signature_deliveries_pending_idx").on(t.organizationId, t.status, t.createdAt),
  index("signature_deliveries_provider_idx").on(t.providerMessageId),
  check("signature_deliveries_attempt_positive", sql`${t.attempt} > 0`),
]).enableRLS();

export const signatureExternalRequests = pgTable("signature_external_requests", {
  id: identity(),
  organizationId: organization(),
  status: externalRequestStatus("status").notNull().default("submitted"),
  requesterEmail: text("requester_email").notNull(),
  requesterEmailHash: text("requester_email_hash").notNull(),
  trackingTokenHash: text("tracking_token_hash").unique(),
  confirmationTokenHash: text("confirmation_token_hash").unique(),
  confirmationExpiresAt: timestamp("confirmation_expires_at", { withTimezone: true }),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (t) => [
  unique("signature_external_requests_org_id_unique").on(t.organizationId, t.id),
  index("signature_external_requests_org_status_idx").on(t.organizationId, t.status, t.createdAt),
  index("signature_external_requests_requester_idx").on(t.organizationId, t.requesterEmailHash),
]).enableRLS();

export const signatureExternalRequestPeople = pgTable("signature_external_request_people", {
  id: identity(),
  organizationId: organization(),
  requestId: uuid("request_id").notNull(),
  fullName: text("full_name").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("signature_external_request_people_org_id_unique").on(t.organizationId, t.id),
  foreignKey({ columns: [t.organizationId, t.requestId], foreignColumns: [signatureExternalRequests.organizationId, signatureExternalRequests.id], name: "signature_external_request_people_request_fk" }),
  index("signature_external_request_people_request_idx").on(t.organizationId, t.requestId),
]).enableRLS();

export const signatureExternalRequestLines = pgTable("signature_external_request_lines", {
  id: identity(),
  organizationId: organization(),
  requestId: uuid("request_id").notNull(),
  personId: uuid("person_id").notNull(),
  companyId: uuid("company_id").notNull(),
  collaboratorId: uuid("collaborator_id"),
  generationJobId: uuid("generation_job_id"),
  email: text("email").notNull(),
  emailHash: text("email_hash").notNull(),
  phone: text("phone"),
  extension: text("extension"),
  positionId: uuid("position_id"),
  productFlags: jsonb("product_flags").$type<("signature" | "profile")[]>().notNull(),
  status: externalRequestLineStatus("status").notNull().default("pending"),
  submittedSnapshot: jsonb("submitted_snapshot").$type<Record<string, unknown>>().notNull(),
  currentSnapshot: jsonb("current_snapshot").$type<Record<string, unknown>>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique("signature_external_request_lines_org_id_unique").on(t.organizationId, t.id),
  foreignKey({ columns: [t.organizationId, t.requestId], foreignColumns: [signatureExternalRequests.organizationId, signatureExternalRequests.id], name: "signature_external_request_lines_request_fk" }),
  foreignKey({ columns: [t.organizationId, t.personId], foreignColumns: [signatureExternalRequestPeople.organizationId, signatureExternalRequestPeople.id], name: "signature_external_request_lines_person_fk" }),
  foreignKey({ columns: [t.organizationId, t.companyId], foreignColumns: [signatureCompanies.organizationId, signatureCompanies.id], name: "signature_external_request_lines_company_fk" }),
  foreignKey({ columns: [t.organizationId, t.collaboratorId], foreignColumns: [signatureCollaborators.organizationId, signatureCollaborators.id], name: "signature_external_request_lines_collaborator_fk" }),
  foreignKey({ columns: [t.organizationId, t.generationJobId], foreignColumns: [signatureJobs.organizationId, signatureJobs.id], name: "signature_external_request_lines_generation_job_fk" }),
  index("signature_external_request_lines_status_idx").on(t.organizationId, t.status, t.createdAt),
  index("signature_external_request_lines_email_idx").on(t.organizationId, t.emailHash),
]).enableRLS();

export const signatureExternalRequestDecisions = pgTable("signature_external_request_decisions", {
  id: identity(),
  organizationId: organization(),
  requestId: uuid("request_id").notNull(),
  lineId: uuid("line_id").notNull(),
  actorId: uuid("actor_id").references(() => users.id),
  action: text("action").notNull(),
  note: text("note"),
  snapshot: snapshot(),
  createdAt: createdAt(),
}, (t) => [
  unique("signature_external_request_decisions_org_id_unique").on(t.organizationId, t.id),
  foreignKey({ columns: [t.organizationId, t.requestId], foreignColumns: [signatureExternalRequests.organizationId, signatureExternalRequests.id], name: "signature_external_request_decisions_request_fk" }),
  foreignKey({ columns: [t.organizationId, t.lineId], foreignColumns: [signatureExternalRequestLines.organizationId, signatureExternalRequestLines.id], name: "signature_external_request_decisions_line_fk" }),
  index("signature_external_request_decisions_line_idx").on(t.organizationId, t.lineId, t.createdAt),
]).enableRLS();

export const signatureExternalRequestDeliveries = pgTable("signature_external_request_deliveries", {
  id: identity(),
  organizationId: organization(),
  requestId: uuid("request_id").notNull(),
  destination: externalRequestDeliveryDestination("destination").notNull(),
  recipient: text("recipient").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  status: signatureDeliveryStatus("status").notNull().default("pending"),
  snapshot: snapshot(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: createdAt(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  lastError: text("last_error"),
}, (t) => [
  unique("signature_external_request_deliveries_org_id_unique").on(t.organizationId, t.id),
  foreignKey({ columns: [t.organizationId, t.requestId], foreignColumns: [signatureExternalRequests.organizationId, signatureExternalRequests.id], name: "signature_external_request_deliveries_request_fk" }),
  index("signature_external_request_deliveries_request_idx").on(t.organizationId, t.requestId, t.createdAt),
]).enableRLS();

export const signatureSettings = pgTable("signature_settings", {
  organizationId: uuid("organization_id").primaryKey().references(() => organizations.id),
  defaultDeliveryMode: signatureDeliveryMode("default_delivery_mode").notNull().default("manual"),
  defaultChannel: signatureChannel("default_channel").notNull().default("email"),
  maxBatchSize: integer("max_batch_size").notNull().default(300),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  check("signature_settings_batch_size_positive", sql`${t.maxBatchSize} > 0`),
  check("signature_settings_automatic_email_only", sql`${t.defaultDeliveryMode} <> 'automatic' OR ${t.defaultChannel} = 'email'`),
]).enableRLS();

export const signatureExternalRequestSettings = pgTable("signature_external_request_settings", {
  organizationId: uuid("organization_id").primaryKey().references(() => organizations.id),
  enabled: boolean("enabled").notNull().default(true),
  verificationRequired: boolean("verification_required").notNull().default(true),
  authorizedDomainsOnly: boolean("authorized_domains_only").notNull().default(true),
  trackingEnabled: boolean("tracking_enabled").notNull().default(true),
  adminEmailNotifications: boolean("admin_email_notifications").notNull().default(true),
  requesterEmailNotifications: boolean("requester_email_notifications").notNull().default(true),
  collaboratorEmailNotifications: boolean("collaborator_email_notifications").notNull().default(true),
  authorizedDomains: jsonb("authorized_domains").$type<string[]>().notNull().default([]),
  availableProducts: jsonb("available_products").$type<("signature" | "profile")[]>().notNull().default(["signature", "profile"]),
  defaultDeliveryDestination: externalRequestDeliveryDestination("default_delivery_destination").notNull().default("requester"),
  formTokenHash: text("form_token_hash").unique(),
  formTokenCreatedAt: timestamp("form_token_created_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}).enableRLS();

export const signatureExternalVerificationChallenges = pgTable("signature_external_verification_challenges", {
  id: identity(),
  organizationId: organization(),
  email: text("email").notNull(),
  emailHash: text("email_hash").notNull(),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  unique("signature_external_verification_org_id_unique").on(t.organizationId, t.id),
  index("signature_external_verification_email_idx").on(t.organizationId, t.emailHash, t.createdAt),
]).enableRLS();

export const signatureExternalSessions = pgTable("signature_external_sessions", {
  id: identity(),
  organizationId: organization(),
  email: text("email").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  unique("signature_external_sessions_org_id_unique").on(t.organizationId, t.id),
  index("signature_external_sessions_expiry_idx").on(t.organizationId, t.expiresAt),
]).enableRLS();

export const signatureEmployeeCounters = pgTable("signature_employee_counters", {
  organizationId: uuid("organization_id").primaryKey().references(() => organizations.id),
  value: integer("value").notNull().default(0),
}, t => [check("signature_employee_counter_nonnegative", sql`${t.value} >= 0`)]).enableRLS();

export const signatureImportPreviews = pgTable("signature_import_previews", {
  id: identity(),
  organizationId: organization(),
  actorId: uuid("actor_id").notNull().references(() => users.id),
  hash: text("hash").notNull(),
  baseHash: text("base_hash").notNull(),
  payload: jsonb("payload").$type<import("./collaborator-types").ImportPreview>().notNull(),
  summary: jsonb("summary").$type<import("./collaborator-types").ImportSummary>(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
}, t => [index("signature_import_previews_org_actor_idx").on(t.organizationId, t.actorId, t.expiresAt)]).enableRLS();

export const signaturesTables = {
  signatureCompanies,
  signatureCatalogEntries,
  signatureCollaborators,
  signatureCollaboratorCompanies,
  signatureAssets,
  signatureTemplates,
  signatureTemplateVersions,
  signatureJobs,
  signatureJobItems,
  signatureDeliveries,
  signatureSettings,
  signatureEmployeeCounters,
  signatureImportPreviews,
} as const;
