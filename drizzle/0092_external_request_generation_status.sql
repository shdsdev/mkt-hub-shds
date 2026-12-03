ALTER TABLE "public"."signature_external_request_lines"
  ADD COLUMN IF NOT EXISTS "generation_job_id" uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'signature_external_request_lines_generation_job_fk'
  ) THEN
    ALTER TABLE "public"."signature_external_request_lines"
      ADD CONSTRAINT "signature_external_request_lines_generation_job_fk"
      FOREIGN KEY ("organization_id", "generation_job_id")
      REFERENCES "public"."signature_jobs" ("organization_id", "id");
  END IF;
END $$;

ALTER TABLE "public"."signature_external_request_lines" REPLICA IDENTITY FULL;

DROP POLICY IF EXISTS "signature_external_request_lines_admin_select" ON "public"."signature_external_request_lines";
CREATE POLICY "signature_external_request_lines_admin_select" ON "public"."signature_external_request_lines"
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM "public"."users" u
      WHERE u.id = auth.uid()
        AND u.status = 'active'
        AND u.role = 'ADMIN'
        AND u.organization_id = "public"."signature_external_request_lines"."organization_id"
    )
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'signature_external_request_lines'
    )
  THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.signature_external_request_lines';
  END IF;
END $$;
