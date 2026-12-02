DO $$ BEGIN
  CREATE TYPE "signature_external_request_status" AS ENUM ('submitted', 'in_review', 'partially_approved', 'ready_to_generate', 'generating', 'generated', 'rejected', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "signature_external_request_line_status" AS ENUM ('pending', 'correction_required', 'approved', 'rejected', 'generating', 'generated', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "signature_external_request_product" AS ENUM ('signature', 'profile');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "signature_external_request_delivery_destination" AS ENUM ('requester', 'collaborators', 'both');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signature_collaborator_company_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "collaborator_id" uuid NOT NULL,
  "company_id" uuid NOT NULL,
  "email" text NOT NULL,
  "phone" text,
  "extension" text,
  "position_id" uuid,
  "department_id" uuid,
  "position_kind" "signature_catalog_kind" GENERATED ALWAYS AS ('position'::signature_catalog_kind) STORED NOT NULL,
  "department_kind" "signature_catalog_kind" GENERATED ALWAYS AS ('department'::signature_catalog_kind) STORED NOT NULL,
  "revision" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "signature_company_profiles_org_id_unique" UNIQUE("organization_id","id"),
  CONSTRAINT "signature_company_profiles_collaborator_company_unique" UNIQUE("organization_id","collaborator_id","company_id"),
  CONSTRAINT "signature_company_profiles_collaborator_fk" FOREIGN KEY ("organization_id","collaborator_id") REFERENCES "signature_collaborators"("organization_id","id"),
  CONSTRAINT "signature_company_profiles_company_fk" FOREIGN KEY ("organization_id","company_id") REFERENCES "signature_companies"("organization_id","id"),
  CONSTRAINT "signature_company_profiles_position_fk" FOREIGN KEY ("organization_id","position_kind","position_id") REFERENCES "signature_catalog_entries"("organization_id","kind","id"),
  CONSTRAINT "signature_company_profiles_department_fk" FOREIGN KEY ("organization_id","department_kind","department_id") REFERENCES "signature_catalog_entries"("organization_id","kind","id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_company_profiles_email_idx" ON "signature_collaborator_company_profiles" ("organization_id","email");--> statement-breakpoint
ALTER TABLE "signature_collaborator_company_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signature_external_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "status" "signature_external_request_status" DEFAULT 'submitted' NOT NULL,
  "requester_email" text NOT NULL,
  "requester_email_hash" text NOT NULL,
  "tracking_token_hash" text NOT NULL UNIQUE,
  "submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "completed_at" timestamp with time zone,
  CONSTRAINT "signature_external_requests_org_id_unique" UNIQUE("organization_id","id"),
  CONSTRAINT "signature_external_requests_org_fk" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_external_requests_org_status_idx" ON "signature_external_requests" ("organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_external_requests_requester_idx" ON "signature_external_requests" ("organization_id","requester_email_hash");--> statement-breakpoint
ALTER TABLE "signature_external_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signature_external_request_people" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "full_name" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "signature_external_request_people_org_id_unique" UNIQUE("organization_id","id"),
  CONSTRAINT "signature_external_request_people_request_fk" FOREIGN KEY ("organization_id","request_id") REFERENCES "signature_external_requests"("organization_id","id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_external_request_people_request_idx" ON "signature_external_request_people" ("organization_id","request_id");--> statement-breakpoint
ALTER TABLE "signature_external_request_people" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signature_external_request_lines" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "person_id" uuid NOT NULL,
  "company_id" uuid NOT NULL,
  "collaborator_id" uuid,
  "email" text NOT NULL,
  "email_hash" text NOT NULL,
  "phone" text,
  "extension" text,
  "position_id" uuid,
  "product_flags" jsonb NOT NULL,
  "status" "signature_external_request_line_status" DEFAULT 'pending' NOT NULL,
  "submitted_snapshot" jsonb NOT NULL,
  "current_snapshot" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "signature_external_request_lines_org_id_unique" UNIQUE("organization_id","id"),
  CONSTRAINT "signature_external_request_lines_request_fk" FOREIGN KEY ("organization_id","request_id") REFERENCES "signature_external_requests"("organization_id","id"),
  CONSTRAINT "signature_external_request_lines_person_fk" FOREIGN KEY ("organization_id","person_id") REFERENCES "signature_external_request_people"("organization_id","id"),
  CONSTRAINT "signature_external_request_lines_company_fk" FOREIGN KEY ("organization_id","company_id") REFERENCES "signature_companies"("organization_id","id"),
  CONSTRAINT "signature_external_request_lines_collaborator_fk" FOREIGN KEY ("organization_id","collaborator_id") REFERENCES "signature_collaborators"("organization_id","id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_external_request_lines_status_idx" ON "signature_external_request_lines" ("organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_external_request_lines_email_idx" ON "signature_external_request_lines" ("organization_id","email_hash");--> statement-breakpoint
ALTER TABLE "signature_external_request_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signature_external_request_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "line_id" uuid NOT NULL,
  "actor_id" uuid,
  "action" text NOT NULL,
  "note" text,
  "snapshot" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "signature_external_request_decisions_org_id_unique" UNIQUE("organization_id","id"),
  CONSTRAINT "signature_external_request_decisions_request_fk" FOREIGN KEY ("organization_id","request_id") REFERENCES "signature_external_requests"("organization_id","id"),
  CONSTRAINT "signature_external_request_decisions_line_fk" FOREIGN KEY ("organization_id","line_id") REFERENCES "signature_external_request_lines"("organization_id","id"),
  CONSTRAINT "signature_external_request_decisions_actor_fk" FOREIGN KEY ("actor_id") REFERENCES "users"("id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_external_request_decisions_line_idx" ON "signature_external_request_decisions" ("organization_id","line_id","created_at");--> statement-breakpoint
ALTER TABLE "signature_external_request_decisions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signature_external_request_deliveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "destination" "signature_external_request_delivery_destination" NOT NULL,
  "recipient" text NOT NULL,
  "idempotency_key" text NOT NULL UNIQUE,
  "status" "signature_delivery_status" DEFAULT 'pending' NOT NULL,
  "snapshot" jsonb NOT NULL,
  "created_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "completed_at" timestamp with time zone,
  "last_error" text,
  CONSTRAINT "signature_external_request_deliveries_org_id_unique" UNIQUE("organization_id","id"),
  CONSTRAINT "signature_external_request_deliveries_request_fk" FOREIGN KEY ("organization_id","request_id") REFERENCES "signature_external_requests"("organization_id","id"),
  CONSTRAINT "signature_external_request_deliveries_actor_fk" FOREIGN KEY ("created_by") REFERENCES "users"("id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_external_request_deliveries_request_idx" ON "signature_external_request_deliveries" ("organization_id","request_id","created_at");--> statement-breakpoint
ALTER TABLE "signature_external_request_deliveries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signature_external_request_settings" (
  "organization_id" uuid PRIMARY KEY NOT NULL REFERENCES "organizations"("id"),
  "enabled" boolean DEFAULT true NOT NULL,
  "verification_required" boolean DEFAULT true NOT NULL,
  "authorized_domains_only" boolean DEFAULT true NOT NULL,
  "tracking_enabled" boolean DEFAULT true NOT NULL,
  "admin_email_notifications" boolean DEFAULT true NOT NULL,
  "requester_email_notifications" boolean DEFAULT true NOT NULL,
  "collaborator_email_notifications" boolean DEFAULT true NOT NULL,
  "authorized_domains" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "available_products" jsonb DEFAULT '["signature","profile"]'::jsonb NOT NULL,
  "default_delivery_destination" "signature_external_request_delivery_destination" DEFAULT 'requester' NOT NULL,
  "form_token_hash" text UNIQUE,
  "form_token_created_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "signature_external_request_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signature_external_verification_challenges" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "email" text NOT NULL,
  "email_hash" text NOT NULL,
  "code_hash" text NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "consumed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "signature_external_verification_org_id_unique" UNIQUE("organization_id","id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_external_verification_email_idx" ON "signature_external_verification_challenges" ("organization_id","email_hash","created_at");--> statement-breakpoint
ALTER TABLE "signature_external_verification_challenges" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signature_external_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "email" text NOT NULL,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "signature_external_sessions_org_id_unique" UNIQUE("organization_id","id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_external_sessions_expiry_idx" ON "signature_external_sessions" ("organization_id","expires_at");--> statement-breakpoint
ALTER TABLE "signature_external_sessions" ENABLE ROW LEVEL SECURITY;
