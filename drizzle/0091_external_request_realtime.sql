-- Let active signature administrators receive only their organization's request
-- events through Supabase Realtime.
ALTER TABLE "public"."signature_external_requests" REPLICA IDENTITY FULL;

DROP POLICY IF EXISTS "signature_external_requests_admin_select" ON "public"."signature_external_requests";
CREATE POLICY "signature_external_requests_admin_select" ON "public"."signature_external_requests"
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM "public"."users" u
      WHERE u.id = auth.uid()
        AND u.status = 'active'
        AND u.role = 'ADMIN'
        AND u.organization_id = "public"."signature_external_requests"."organization_id"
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
        AND tablename = 'signature_external_requests'
    )
  THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.signature_external_requests';
  END IF;
END $$;
