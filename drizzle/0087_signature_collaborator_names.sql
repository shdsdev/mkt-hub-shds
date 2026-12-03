ALTER TABLE signature_collaborators
  ADD COLUMN IF NOT EXISTS given_name text,
  ADD COLUMN IF NOT EXISTS paternal_surname text,
  ADD COLUMN IF NOT EXISTS maternal_surname text;

UPDATE signature_collaborators
SET
  given_name = CASE
    WHEN array_length(regexp_split_to_array(btrim(full_name), '\s+'), 1) >= 3
      THEN (regexp_split_to_array(btrim(full_name), '\s+'))[1]
    WHEN array_length(regexp_split_to_array(btrim(full_name), '\s+'), 1) = 2
      THEN (regexp_split_to_array(btrim(full_name), '\s+'))[1]
    ELSE NULL
  END,
  paternal_surname = CASE
    WHEN array_length(regexp_split_to_array(btrim(full_name), '\s+'), 1) >= 2
      THEN (regexp_split_to_array(btrim(full_name), '\s+'))[2]
    ELSE NULL
  END,
  maternal_surname = CASE
    WHEN array_length(regexp_split_to_array(btrim(full_name), '\s+'), 1) = 3
      THEN array_to_string((regexp_split_to_array(btrim(full_name), '\s+'))[3:array_length(regexp_split_to_array(btrim(full_name), '\s+'), 1)], ' ')
    ELSE NULL
  END
WHERE given_name IS NULL AND paternal_surname IS NULL;
