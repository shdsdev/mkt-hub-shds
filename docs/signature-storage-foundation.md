# Signature data and private files

The signature module now has a database schema and internal private-asset services. Both migrations passed validation in an isolated, disposable PostgreSQL instance. They have **not been applied to the Hub database**; live Supabase Storage setup is also pending. No collaborator UI, upload endpoint, editor, production font parser, or email workflow is enabled by this foundation.

## Validate locally without external changes

```powershell
pnpm exec vitest run src/modules/signatures "app/api/utilities/signatures/assets/[assetId]/route.test.ts"
pnpm typecheck
pnpm exec tsx scripts/setup-signature-storage.ts
```

The last command is a dry run: it does not initialize the administrative client or call Supabase. It prints only the bucket name and intended restrictions, not credentials.

## Database deployment

Review `drizzle/0083_signature_generator_foundation.sql` and `drizzle/0084_signature_catalog_kind_integrity.sql` before applying them through the existing migration workflow to an explicitly selected disposable development database.

It adds eleven organization-scoped tables for companies, catalogs, collaborators, company associations, assets, templates, template versions, jobs, items, deliveries, and settings. Employee numbers are text, trimmed, nonempty, and unique within an organization. Composite foreign keys prevent company/collaborator/template/asset references crossing organization boundaries.

All new tables enable RLS without browser-facing policies. The Hub's trusted database role accesses them only behind application authorization. Asset metadata is immutable; published template payloads cannot change or be deleted, although published/archived state may change. Catalog references enforce both tenant and kind, so a department cannot be assigned as a position. Do not run these migrations directly against production during feature development.

The idempotent `bootstrapSignatureOrganization` service provisions the three approved companies and manual/email defaults without overwriting customized records. The future authenticated module entry calls it after administrator validation; it is not called during import, module initialization, or this setup.

## Storage deployment

Server settings:

- Existing `NEXT_PUBLIC_SUPABASE_URL`: project endpoint.
- Existing `SUPABASE_SERVICE_ROLE_KEY`: server-only administrative secret; never expose it to the browser.
- `SIGNATURES_STORAGE_BUCKET`: defaults to `signatures-private`.

Use a dedicated bucket; do not point this feature at an existing general-purpose bucket. After confirming the correct project and reviewing the dry run, an operator may run:

```powershell
pnpm exec tsx scripts/setup-signature-storage.ts --apply
```

This explicitly creates a private bucket with a 10 MiB limit and the four allowed MIME types. It refuses to change an incompatible existing bucket and adds no public/authenticated object policies. Independently inspect project Storage policies for broad policies applying to all buckets before deployment.

The runtime adapter checks the bucket is private before each operation, uses administrative credentials only on the server, uploads with `upsert: false`, and applies a 15-second request deadline. The bucket-size limit is important because SDK downloads return a Blob before the application can verify its size.

## File and permission boundary

`GET /api/utilities/signatures/assets/:assetId`:

1. Requires a currently active administrator.
2. Derives organization exclusively from the authenticated profile.
3. Looks up metadata by organization and immutable asset UUID.
4. Verifies storage path, bounded size, and SHA-256 before returning bytes.
5. Returns an attachment with `private, no-store`, `nosniff`, and an encoded filename.

Wrong-organization and missing UUIDs both return 404. Unexpected provider/database details are not returned to the client. There are no public URLs or signed share links.

The internal service accepts single-frame PNG/JPEG backgrounds and PNG artifacts; it checks content against declared MIME, decodes images with pixel/time limits, and rejects active/raw SVG. SVG sanitation and rasterization remain future work.

Font storage performs only bounded TTF/OTF table-directory checks; it does not register or shape a font. Fonts remain untrusted after storage. Isolate the entire font pipeline before allowing uploaded fonts to reach the renderer, as described in `signature-rendering-proof.md`.

## Failure recovery

Confirmed metadata constraint rejection cleans up only the newly created object. A database timeout is an unknown commit outcome: retain the bytes, attempt to find the committed metadata, and otherwise log the UUID for reconciliation. Never delete a possibly committed file just because its acknowledgement was lost.

An interrupted upload can also leave an unreferenced object. Production release requires an operator-reviewed reconciliation/retention process; this phase does not automatically delete files.

## Database integration gate

With a local Docker engine running, reproduce the isolated verification:

```powershell
pnpm exec tsx scripts/verify-signature-database.ts
```

This command requires Docker 28 or newer and may download `postgres:17-alpine`. It verifies and pins the effective local Docker IPC endpoint, creates a uniquely labeled, memory/CPU-limited container with temporary in-memory database storage, binds a random port to loopback only, and supplies synthetic shared-table contracts and browser roles. It applies only migrations 0083/0084, executes the seven integration cases, and removes only its owned container, including failure paths. Both child-process database variables point to this disposable instance. It does not use the Hub database or Supabase credentials. This verifies real PostgreSQL constraints/triggers/RLS, not a complete Supabase installation.

Validation evidence: both migrations applied and all seven integration cases passed in PostgreSQL 17. The disposable container was removed afterward. PostgreSQL emitted a nonblocking identifier-truncation notice for one auto-generated organization foreign-key name.

Integration tests are opt-in through `SIGNATURES_TEST_DATABASE_URL`, pointing to a disposable database with the migration already applied. They never fall back to the application `DATABASE_URL`; their fixtures roll back.

Without that environment variable they are skipped during the general suite; use the harness above to run them explicitly. Seven opt-in cases cover identity uniqueness, cross-tenant links, normalized catalogs, kind-aware references, real concurrent inserts, immutability triggers, and browser-role RLS. The RLS test grants SELECT only within its rollback transaction to distinguish row security from a missing table grant. Applying the migrations to the intended Hub development environment and testing a real private Supabase bucket still require operator approval.
- Local infrastructure is now enabled: the private `signatures-private` bucket
  was created in Supabase local after correcting the active local demo keys in
  `.env` (production credentials remain out of the local runtime).
- Administrators can upload validated PNG/JPEG backgrounds and TTF/OTF fonts
  from the templates screen. Uploads remain organization-scoped and private.
- `pnpm signatures:worker` runs the isolated renderer queue locally. Rendering
  uses a child process, bounded JSON/base64 payloads, a timeout, leases, and
  persisted `artifact` assets. Manual download prefers those artifacts.
- Local delivery currently returns deterministic local receipts only; no
  provider or real email is called.
