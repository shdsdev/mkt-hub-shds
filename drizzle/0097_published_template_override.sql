CREATE OR REPLACE FUNCTION public.signature_protect_published_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF OLD.status IN ('published', 'archived') THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Published signature versions cannot be deleted' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'draft' THEN
      RAISE EXCEPTION 'Published signature payloads cannot become drafts' USING ERRCODE = '23514';
    END IF;
    IF (to_jsonb(NEW) - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'status')
      AND current_setting('app.signature_template_override', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'Published signature payloads are immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
