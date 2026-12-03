-- Asset metadata remains immutable during normal application mutations.
-- Explicit maintenance deletion is allowed only inside a transaction that
-- enables this local transaction setting.
CREATE OR REPLACE FUNCTION public.signature_reject_asset_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'DELETE'
    AND current_setting('app.signature_asset_maintenance', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Signature asset versions are immutable' USING ERRCODE = '23514';
END;
$$;
