ALTER TYPE "signature_external_request_status" ADD VALUE IF NOT EXISTS 'pending_confirmation';--> statement-breakpoint
ALTER TABLE "signature_external_requests"
  ALTER COLUMN "tracking_token_hash" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "confirmation_token_hash" text UNIQUE,
  ADD COLUMN IF NOT EXISTS "confirmation_expires_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "confirmed_at" timestamp with time zone;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_external_requests_confirmation_idx"
  ON "signature_external_requests" ("confirmation_token_hash", "confirmation_expires_at");
