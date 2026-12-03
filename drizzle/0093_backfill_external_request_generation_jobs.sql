WITH candidates AS (
  SELECT
    line.id AS line_id,
    job.id AS job_id,
    row_number() OVER (
      PARTITION BY line.id
      ORDER BY abs(extract(epoch FROM (job.created_at - line.updated_at)))
    ) AS match_rank
  FROM "public"."signature_external_request_lines" line
  INNER JOIN "public"."signature_jobs" job
    ON job.organization_id = line.organization_id
    AND job.company_id = line.company_id
    AND line.collaborator_id IS NOT NULL
    AND job.snapshot->'collaboratorIds' @> jsonb_build_array(line.collaborator_id::text)
  WHERE line.status = 'generating'
    AND line.generation_job_id IS NULL
)
UPDATE "public"."signature_external_request_lines" line
SET
  generation_job_id = candidates.job_id,
  updated_at = now()
FROM candidates
WHERE candidates.match_rank = 1
  AND candidates.line_id = line.id;
