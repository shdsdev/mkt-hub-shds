ALTER TABLE "signature_collaborators" DROP CONSTRAINT "signature_collaborators_position_fk";
--> statement-breakpoint
ALTER TABLE "signature_collaborators" DROP CONSTRAINT "signature_collaborators_department_fk";
--> statement-breakpoint
ALTER TABLE "signature_collaborators" ADD COLUMN "position_kind" "signature_catalog_kind" GENERATED ALWAYS AS ('position'::signature_catalog_kind) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "signature_collaborators" ADD COLUMN "department_kind" "signature_catalog_kind" GENERATED ALWAYS AS ('department'::signature_catalog_kind) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "signature_catalog_entries" ADD CONSTRAINT "signature_catalog_org_kind_id_unique" UNIQUE("organization_id","kind","id");--> statement-breakpoint
ALTER TABLE "signature_collaborators" ADD CONSTRAINT "signature_collaborators_position_fk" FOREIGN KEY ("organization_id","position_kind","position_id") REFERENCES "public"."signature_catalog_entries"("organization_id","kind","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_collaborators" ADD CONSTRAINT "signature_collaborators_department_fk" FOREIGN KEY ("organization_id","department_kind","department_id") REFERENCES "public"."signature_catalog_entries"("organization_id","kind","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
