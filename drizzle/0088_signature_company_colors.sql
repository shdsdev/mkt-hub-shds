ALTER TABLE "signature_companies" ADD COLUMN "color" text;--> statement-breakpoint
ALTER TABLE "signature_companies" ADD CONSTRAINT "signature_companies_color_hex" CHECK ("signature_companies"."color" IS NULL OR "signature_companies"."color" ~ '^#[0-9A-Fa-f]{6}$');
