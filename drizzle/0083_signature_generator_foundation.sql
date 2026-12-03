CREATE TYPE "public"."signature_asset_kind" AS ENUM('background', 'font', 'artifact');--> statement-breakpoint
CREATE TYPE "public"."signature_catalog_kind" AS ENUM('position', 'department');--> statement-breakpoint
CREATE TYPE "public"."signature_channel" AS ENUM('email', 'whatsapp');--> statement-breakpoint
CREATE TYPE "public"."signature_delivery_event" AS ENUM('email', 'download', 'chat_opened');--> statement-breakpoint
CREATE TYPE "public"."signature_delivery_mode" AS ENUM('manual', 'automatic');--> statement-breakpoint
CREATE TYPE "public"."signature_delivery_status" AS ENUM('pending', 'processing', 'submitted', 'delivered', 'failed', 'held', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."signature_generation_status" AS ENUM('pending', 'processing', 'completed', 'failed', 'cancelled', 'held');--> statement-breakpoint
CREATE TYPE "public"."signature_product_type" AS ENUM('signature', 'profile');--> statement-breakpoint
CREATE TYPE "public"."signature_version_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "signature_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"kind" "signature_asset_kind" NOT NULL,
	"sha256" text NOT NULL,
	"mime" text NOT NULL,
	"byte_size" integer NOT NULL,
	"filename" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "signature_assets_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "signature_assets_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "signature_assets_size_nonnegative" CHECK ("signature_assets"."byte_size" >= 0),
	CONSTRAINT "signature_assets_version_positive" CHECK ("signature_assets"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "signature_assets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_catalog_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" "signature_catalog_kind" NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text GENERATED ALWAYS AS (lower(btrim(name))) STORED NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "signature_catalog_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "signature_catalog_org_kind_name_unique" UNIQUE("organization_id","kind","normalized_name"),
	CONSTRAINT "signature_catalog_name_nonempty" CHECK (length(btrim("signature_catalog_entries"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "signature_catalog_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_collaborator_companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"collaborator_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "signature_links_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "signature_links_org_collaborator_company_unique" UNIQUE("organization_id","collaborator_id","company_id")
);
--> statement-breakpoint
ALTER TABLE "signature_collaborator_companies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_collaborators" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_number" text NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"position_id" uuid,
	"department_id" uuid,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "signature_collaborators_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "signature_collaborators_org_employee_unique" UNIQUE("organization_id","employee_number"),
	CONSTRAINT "signature_collaborators_employee_number_nonempty" CHECK (length(btrim("signature_collaborators"."employee_number")) > 0),
	CONSTRAINT "signature_collaborators_employee_number_trimmed" CHECK ("signature_collaborators"."employee_number" = btrim("signature_collaborators"."employee_number")),
	CONSTRAINT "signature_collaborators_name_nonempty" CHECK (length(btrim("signature_collaborators"."full_name")) > 0),
	CONSTRAINT "signature_collaborators_email_nonempty" CHECK (length(btrim("signature_collaborators"."email")) > 0),
	CONSTRAINT "signature_collaborators_revision_positive" CHECK ("signature_collaborators"."revision" > 0)
);
--> statement-breakpoint
ALTER TABLE "signature_collaborators" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"email_subject" text DEFAULT 'Your corporate signature' NOT NULL,
	"email_body" text DEFAULT 'Your corporate files are attached.' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "signature_companies_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "signature_companies_org_code_unique" UNIQUE("organization_id","code"),
	CONSTRAINT "signature_companies_code_nonempty" CHECK (length(btrim("signature_companies"."code")) > 0),
	CONSTRAINT "signature_companies_name_nonempty" CHECK (length(btrim("signature_companies"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "signature_companies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"collaborator_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"event" "signature_delivery_event" DEFAULT 'email' NOT NULL,
	"channel" "signature_channel" DEFAULT 'email' NOT NULL,
	"status" "signature_delivery_status" DEFAULT 'pending' NOT NULL,
	"recipient" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"attempt" integer DEFAULT 1 NOT NULL,
	"provider_message_id" text,
	"idempotency_key" uuid DEFAULT gen_random_uuid() NOT NULL,
	"last_error" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	CONSTRAINT "signature_deliveries_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "signature_deliveries_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "signature_deliveries_attempt_positive" CHECK ("signature_deliveries"."attempt" > 0)
);
--> statement-breakpoint
ALTER TABLE "signature_deliveries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_job_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"collaborator_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"template_version_id" uuid NOT NULL,
	"type" "signature_product_type" NOT NULL,
	"artifact_asset_id" uuid,
	"generation_status" "signature_generation_status" DEFAULT 'pending' NOT NULL,
	"snapshot" jsonb NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"claim_token" uuid,
	"lease_expires_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "signature_items_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "signature_items_job_collaborator_type_unique" UNIQUE("organization_id","job_id","collaborator_id","type"),
	CONSTRAINT "signature_items_attempts_nonnegative" CHECK ("signature_job_items"."attempts" >= 0)
);
--> statement-breakpoint
ALTER TABLE "signature_job_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"generation_status" "signature_generation_status" DEFAULT 'pending' NOT NULL,
	"delivery_status" "signature_delivery_status" DEFAULT 'pending' NOT NULL,
	"delivery_mode" "signature_delivery_mode" DEFAULT 'manual' NOT NULL,
	"channel" "signature_channel" DEFAULT 'email' NOT NULL,
	"snapshot" jsonb NOT NULL,
	"claim_token" uuid,
	"claimed_at" timestamp with time zone,
	"lease_expires_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "signature_jobs_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "signature_jobs_attempts_nonnegative" CHECK ("signature_jobs"."attempts" >= 0),
	CONSTRAINT "signature_jobs_automatic_email_only" CHECK ("signature_jobs"."delivery_mode" <> 'automatic' OR "signature_jobs"."channel" = 'email')
);
--> statement-breakpoint
ALTER TABLE "signature_jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_settings" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"default_delivery_mode" "signature_delivery_mode" DEFAULT 'manual' NOT NULL,
	"default_channel" "signature_channel" DEFAULT 'email' NOT NULL,
	"max_batch_size" integer DEFAULT 300 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "signature_settings_batch_size_positive" CHECK ("signature_settings"."max_batch_size" > 0),
	CONSTRAINT "signature_settings_automatic_email_only" CHECK ("signature_settings"."default_delivery_mode" <> 'automatic' OR "signature_settings"."default_channel" = 'email')
);
--> statement-breakpoint
ALTER TABLE "signature_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_template_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" "signature_version_status" DEFAULT 'draft' NOT NULL,
	"background_asset_id" uuid NOT NULL,
	"definition" jsonb NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"sha256" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "signature_versions_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "signature_versions_template_version_unique" UNIQUE("organization_id","template_id","version"),
	CONSTRAINT "signature_versions_org_template_id_unique" UNIQUE("organization_id","template_id","id"),
	CONSTRAINT "signature_versions_positive_dimensions" CHECK ("signature_template_versions"."width" > 0 AND "signature_template_versions"."height" > 0 AND "signature_template_versions"."version" > 0),
	CONSTRAINT "signature_versions_published_date" CHECK ("signature_template_versions"."status" <> 'published' OR "signature_template_versions"."published_at" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "signature_template_versions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"type" "signature_product_type" NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "signature_templates_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "signature_templates_company_type_unique" UNIQUE("organization_id","company_id","type")
);
--> statement-breakpoint
ALTER TABLE "signature_templates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "signature_assets" ADD CONSTRAINT "signature_assets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_assets" ADD CONSTRAINT "signature_assets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_catalog_entries" ADD CONSTRAINT "signature_catalog_entries_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_collaborator_companies" ADD CONSTRAINT "signature_collaborator_companies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_collaborator_companies" ADD CONSTRAINT "signature_links_collaborator_fk" FOREIGN KEY ("organization_id","collaborator_id") REFERENCES "public"."signature_collaborators"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_collaborator_companies" ADD CONSTRAINT "signature_links_company_fk" FOREIGN KEY ("organization_id","company_id") REFERENCES "public"."signature_companies"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_collaborators" ADD CONSTRAINT "signature_collaborators_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_collaborators" ADD CONSTRAINT "signature_collaborators_position_fk" FOREIGN KEY ("organization_id","position_id") REFERENCES "public"."signature_catalog_entries"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_collaborators" ADD CONSTRAINT "signature_collaborators_department_fk" FOREIGN KEY ("organization_id","department_id") REFERENCES "public"."signature_catalog_entries"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_companies" ADD CONSTRAINT "signature_companies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_deliveries" ADD CONSTRAINT "signature_deliveries_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_deliveries" ADD CONSTRAINT "signature_deliveries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_deliveries" ADD CONSTRAINT "signature_deliveries_job_fk" FOREIGN KEY ("organization_id","job_id") REFERENCES "public"."signature_jobs"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_deliveries" ADD CONSTRAINT "signature_deliveries_collaborator_fk" FOREIGN KEY ("organization_id","collaborator_id") REFERENCES "public"."signature_collaborators"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_deliveries" ADD CONSTRAINT "signature_deliveries_company_fk" FOREIGN KEY ("organization_id","company_id") REFERENCES "public"."signature_companies"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_job_items" ADD CONSTRAINT "signature_job_items_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_job_items" ADD CONSTRAINT "signature_items_job_fk" FOREIGN KEY ("organization_id","job_id") REFERENCES "public"."signature_jobs"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_job_items" ADD CONSTRAINT "signature_items_collaborator_fk" FOREIGN KEY ("organization_id","collaborator_id") REFERENCES "public"."signature_collaborators"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_job_items" ADD CONSTRAINT "signature_items_company_fk" FOREIGN KEY ("organization_id","company_id") REFERENCES "public"."signature_companies"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_job_items" ADD CONSTRAINT "signature_items_version_fk" FOREIGN KEY ("organization_id","template_version_id") REFERENCES "public"."signature_template_versions"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_job_items" ADD CONSTRAINT "signature_items_artifact_fk" FOREIGN KEY ("organization_id","artifact_asset_id") REFERENCES "public"."signature_assets"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_jobs" ADD CONSTRAINT "signature_jobs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_jobs" ADD CONSTRAINT "signature_jobs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_jobs" ADD CONSTRAINT "signature_jobs_company_fk" FOREIGN KEY ("organization_id","company_id") REFERENCES "public"."signature_companies"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_settings" ADD CONSTRAINT "signature_settings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_template_versions" ADD CONSTRAINT "signature_template_versions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_template_versions" ADD CONSTRAINT "signature_template_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_template_versions" ADD CONSTRAINT "signature_versions_template_fk" FOREIGN KEY ("organization_id","template_id") REFERENCES "public"."signature_templates"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_template_versions" ADD CONSTRAINT "signature_versions_background_fk" FOREIGN KEY ("organization_id","background_asset_id") REFERENCES "public"."signature_assets"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_templates" ADD CONSTRAINT "signature_templates_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_templates" ADD CONSTRAINT "signature_templates_company_fk" FOREIGN KEY ("organization_id","company_id") REFERENCES "public"."signature_companies"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "signature_links_active_company_idx" ON "signature_collaborator_companies" USING btree ("organization_id","company_id","collaborator_id") WHERE "signature_collaborator_companies"."active" = true;--> statement-breakpoint
CREATE INDEX "signature_collaborators_org_email_idx" ON "signature_collaborators" USING btree ("organization_id","email");--> statement-breakpoint
CREATE INDEX "signature_deliveries_pending_idx" ON "signature_deliveries" USING btree ("organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "signature_deliveries_provider_idx" ON "signature_deliveries" USING btree ("provider_message_id");--> statement-breakpoint
CREATE INDEX "signature_items_claim_idx" ON "signature_job_items" USING btree ("generation_status","lease_expires_at");--> statement-breakpoint
CREATE INDEX "signature_jobs_claim_idx" ON "signature_jobs" USING btree ("generation_status","available_at","lease_expires_at");--> statement-breakpoint
CREATE INDEX "signature_jobs_org_created_idx" ON "signature_jobs" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "signature_versions_one_published_unique" ON "signature_template_versions" USING btree ("template_id") WHERE "signature_template_versions"."status" = 'published';--> statement-breakpoint
CREATE INDEX "signature_versions_template_status_idx" ON "signature_template_versions" USING btree ("organization_id","template_id","status");--> statement-breakpoint
-- Asset versions are immutable. Retention/deletion needs a separately reviewed maintenance path.
CREATE FUNCTION public.signature_reject_asset_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  RAISE EXCEPTION 'Signature asset versions are immutable' USING ERRCODE = '23514';
END;
$$;--> statement-breakpoint
CREATE TRIGGER signature_assets_immutable
BEFORE UPDATE OR DELETE ON public.signature_assets
FOR EACH ROW EXECUTE FUNCTION public.signature_reject_asset_mutation();--> statement-breakpoint
-- Publishing freezes the payload. Only switching published/archived state is permitted afterward.
CREATE FUNCTION public.signature_protect_published_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF OLD.status IN ('published', 'archived') THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Published signature versions cannot be deleted' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'draft'
      OR (to_jsonb(NEW) - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'status') THEN
      RAISE EXCEPTION 'Published signature payloads are immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER signature_template_versions_immutable
BEFORE UPDATE OR DELETE ON public.signature_template_versions
FOR EACH ROW EXECUTE FUNCTION public.signature_protect_published_version();
