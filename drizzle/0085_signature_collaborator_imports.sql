-- Generated for Task 3. Requires separate approval before application.
CREATE TABLE "signature_employee_counters" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"value" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "signature_employee_counter_nonnegative" CHECK ("signature_employee_counters"."value" >= 0)
);
--> statement-breakpoint
ALTER TABLE "signature_employee_counters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "signature_import_previews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"hash" text NOT NULL,
	"base_hash" text NOT NULL,
	"payload" jsonb NOT NULL,
	"summary" jsonb,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "signature_import_previews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "signature_employee_counters" ADD CONSTRAINT "signature_employee_counters_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_import_previews" ADD CONSTRAINT "signature_import_previews_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_import_previews" ADD CONSTRAINT "signature_import_previews_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "signature_import_previews_org_actor_idx" ON "signature_import_previews" USING btree ("organization_id","actor_id","expires_at");
