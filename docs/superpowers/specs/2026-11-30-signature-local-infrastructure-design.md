# Local Signature Infrastructure Design

## Goal

Make the signature generator fully testable on the local stack: administrators
can upload approved assets, publish a template, generate PNG artifacts through
an isolated worker process, download persisted artifacts, and exercise delivery
through a local mail adapter without sending real email.

## Scope

- Supabase local Storage remains private and uses the existing asset metadata
  and integrity checks.
- Asset uploads are administrator-only and organization-scoped.
- Rendering runs in a separate Node child process with a bounded job payload;
  the web process never parses production fonts directly.
- Generated PNGs are stored as `artifact` assets and linked to job items.
- The worker claims pending jobs with the existing lease fields and is safe to
  retry.
- Automatic email is local-only through a development mail adapter; production
  provider configuration is deferred.
- No cloud provisioning, production secrets, or real email delivery.

## Data Flow

1. Admin submits a background/font file through the templates screen.
2. The server action validates the file, uploads it to private local Storage,
   and persists metadata.
3. A published template and generation request create immutable job/item
   snapshots.
4. `pnpm signatures:worker` claims a job, invokes the isolated renderer for
   each item, stores PNG artifacts, and updates item/job status.
5. Manual download reads the persisted artifact. Local automatic delivery
   records a delivery event and writes to the configured local mail adapter.

## Safety

- Every query validates organization ownership.
- Asset MIME, size, signature, dimensions, and SHA-256 are verified.
- Font bytes cross the worker boundary only as bounded buffers.
- Child processes receive no secrets and are killed on timeout.
- Artifact persistence is idempotent by item and content hash.

## Verification

- Unit tests cover upload parsing, worker payload limits, claim/retry state
  transitions, artifact persistence, and local mail behavior.
- Disposable PostgreSQL verification covers the existing schema and worker
  transitions.
- Browser QA proves upload, template publication, generation, and download
  against local Supabase.
