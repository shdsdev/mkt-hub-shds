# Signature collaborator directory and reviewed imports

## Scope and deployment gate

Task 3 provides the administrator-only collaborator directory at
`/utilities/signatures/collaborators`. The other three sections are explicitly
unavailable, not placeholder generation/configuration workflows.

`0085_signature_collaborator_imports.sql` and `meta/0085_snapshot.json` add:

- `signature_employee_counters`: an organization-owned sequence counter.
- `signature_import_previews`: actor/organization-bound review payloads, integrity
  hashes, base-state hashes, expiry, and durable application receipts.

The migration was applied by the parent session only to the explicitly authorized
local Hub database on port 55422. Applying it elsewhere requires separate approval. Existing 0083/0084
remain prerequisites. Neither this work nor its default tests provision a cloud
bucket, upload fonts/backgrounds, render signatures, or send mail.

Initial company provisioning remains the existing
`bootstrapSignatureOrganization` foundation operation. Unknown spreadsheet
companies are never provisioned by the importer.

## Public interfaces

Application routes import exclusively from `@/modules/signatures`:

- `getCollaboratorData(scope)`
- `createCollaborator(scope, input)`
- `updateCollaborator(scope, id, input)`; editing requires `expectedRevision`
- `setCompanyActivity(scope, collaboratorId, companyId, active)`
- `createCatalog(scope, kind, name)`
- `parseImportFile(file)`; server parsing helper, called only after route/action authorization
- `previewImport(scope, file)`
- `commitImport(scope, previewId, resolutions)`

Every directory/catalog/import service operation reauthorizes the current active
administrator with `requireSignatureAdmin` and compares the caller's scope with
the server session. Layout, page, and server actions also gate access.
Browser input never supplies an authoritative organization or actor.

Collaborators have immutable UUIDs. Employee numbers are trimmed **text**,
organization-unique and editable, preserving values such as `00012`. The
engineering default is `EMP-000001`, with a minimum of six decimal digits and no
reset after six digits. A per-organization transaction advisory lock and locked
counter row serialize automatic and manual writes across application instances.
Allocation skips occupied manual numbers. The database uniqueness constraint is
the final defense against writers outside this service. Failed transactions
roll back counter increments as well as collaborator/catalog/link changes.

Position/department IDs retain the existing organization-and-kind-aware foreign
keys. Catalog names are reused by trimmed lowercase identity **within their
kind**. Creating a department cannot satisfy a position reference.

Updates increment `revision`, including company activity changes. They do not
mutate historical artifacts, initiate generation or send notifications. Later
generation/history code must compare its stored collaborator revision against
the current revision to label older artifacts. No automatic artifact-rewriting
or dispatch hook was added here.

## Reviewed import protocol

1. Authenticate; inspect a bounded local file without writing collaborator data.
2. Select a worksheet explicitly if more than one nonempty worksheet exists.
3. Map columns using editable Spanish/English suggestions. A company can be
   identified by an existing code/name, an explicit token-to-existing-company
   mapping, or a selected common company. Omit the company column to apply only
   a common company.
4. Persist a review for 30 minutes with row identities, proposed changes,
   explicit clears, new catalog values, row errors, and identity conflicts.
5. Review and explicitly confirm. Rows with errors/conflicts must be excluded or
   resolved before application. A single unambiguous candidate can be explicitly
   accepted for an unknown-number/existing-email case. Two existing people are
   never merged; exclude the row and correct the source data.
6. Reauthenticate, acquire the organization lock and database row locks, verify
   actor/org, expiry, row hash and base-state hash, then apply everything and
   save its summary in the **same transaction**.

Supplied employee number wins identity matching. Email fallback is allowed only
when that number is absent. Unknown number plus an existing email is not a
silent update or insert. Duplicate numbers, duplicate source emails, duplicate
resolved targets, and number/email disagreement cannot silently overwrite data.

The base-state hash includes collaborator revisions, shared values, company
links, catalogs and companies. It deliberately invalidates a review even for an
unrelated edit in the same organization: conservative re-review is preferable to
silently applying a different result. Row locks prevent ordinary updates to
existing referenced data while committing. Database uniqueness/FKs protect
against external writers that bypass the advisory-lock convention.

Missing optional columns preserve values. A mapped empty optional cell is an
explicit clear displayed in the review. Missing or blank employee numbers keep
the matched number or allocate one for a new collaborator. Company links omitted
from an import remain unchanged, including previously inactive associations.
Mentioned existing associations are activated; none are physically deleted.

Applied preview IDs return the saved summary on retries, including after process
restart or concurrent double-submission. A retry does not apply new resolutions.
Committed receipts are retained; expired **uncommitted** reviews are pruned when
preparing another review. No irreversible scheduled retention policy was added.
Only this administrator's organization is queried. Review payloads contain
personal data and must be included in the same private database backup/access
controls as collaborator records; no file contents are sent to external tools.

## Parser decision, limits and security

Current Context7 documentation was consulted for `read-excel-file`, `yauzl`,
and `csv-parse`. The selected versions are:

- `read-excel-file` 9.3.20: narrow read-only Node XLSX parser, not a general
  spreadsheet editor. Raw numeric strings avoid JavaScript numeric coercion.
  Text cells preserve leading zeros; Excel display-only zero padding is **not**
  recovered. Administrators must store employee numbers as text in Excel.
- `yauzl` 3.4.0 plus development-only `@types/yauzl` 3.4.0: lazy, streaming ZIP
  preflight with actual inflated-byte counting and declared-size validation.
  This is necessary because a compressed upload size alone does not bound XML
  expansion or sparse row allocation in a spreadsheet parser.
- `csv-parse` 7.0.3: quoted fields/newlines, UTF-8 BOM, consistent column counts
  and bounded record size without numerical casting.

Tradeoff: three focused dependencies and intentionally strict workbook
acceptance instead of a broad Excel editor with macros/formula capabilities.
The XLSX reader is invoked only after archive preflight. Neither it nor the CSV
path executes formulas or uses cached formula results.

Enforced limits:

- 512 KiB upload; fits under Next's default 1 MiB Server Action request limit
  without changing global upload configuration.
- 2,000 data rows and 64 columns per worksheet; at most 16 nonempty worksheets.
- 128 ZIP entries, 4 MiB per expanded entry, 20 MiB aggregate actual expansion.
- 32 KiB CSV records; 2,000 characters per cell, with tighter field limits.
- 20 open reviews per organization; 20,000 collaborators per organization in
  this bounded directory implementation. Filtering/pagination is client-side
  over that authorized directory snapshot, not a claim of unbounded scalability.

Reject `.xls`, `.xlsm`, encrypted ZIP entries, duplicate/unsafe ZIP paths,
embedded binaries/macros/ActiveX, external-link parts/relationships, XML
DTDs/entities, unsupported XML encodings, formulas (including cached formulas),
oversized sheet coordinates/dimensions and unsupported date/boolean cell values.
CSV formula-looking prefixes are rejected, with numeric international phones
allowed. No spreadsheet export is introduced; any future CSV/XLSX export must
escape formula prefixes independently.

`pnpm audit --json` on 2026-11-30 reported 82 existing-tree advisories:
11 low, 45 moderate, 20 high, 6 critical. The new parser packages and their
parser dependency paths had no matching advisories in that run. This is not a
clean-repository security claim: existing Next.js, Zod, tooling and other
dependencies have outstanding advisories and need an independent upgrade review.
No unrelated framework/dependency upgrades were performed.

## UI behavior and verification

The UI uses the existing Base UI premium Select, animated `Checkbox`, theme
tokens and shared Button/Input components. There are no native selects.
Labels, text status badges, error-summary focus, explicit confirmation,
pending/disabled controls, horizontally contained tables, mobile stacking and
keyboard-reachable checkboxes are included. DOM tests do not prove visual
overflow or real-browser keyboard behavior; independent browser QA is required.

Database tests use only `SIGNATURES_TEST_DATABASE_URL`, never application
`DATABASE_URL`, and expect 0083–0085 to be applied separately to an explicitly
disposable database. The new integration suite exercises actual concurrent
allocation/duplicates, persisted receipt retries after service reconstruction,
and stale-preview rejection with no partial catalog writes. It does not create
or apply migrations.

Commands:

```sh
pnpm exec vitest run src/modules/signatures "app/(protected)/utilities/signatures"
pnpm typecheck
pnpm test
pnpm exec eslint src/modules/signatures "app/(protected)/utilities/signatures" "app/(protected)/sidebar.tsx" src/components/ui/badge.tsx
```

Default runs explicitly skip database suites when their disposable database URL
is absent. Run the integration suite only after independent approval/provisioning:

```sh
pnpm exec vitest run src/modules/signatures/collaborators.integration.test.ts
```

The implementation agent has not claimed browser QA, production readiness,
deployment approval, or an applied 0085 migration. The parent session owns those
checks. No commits or changes to the external plan ledger were made.

### Observed verification, 2026-11-30

- Focused command above: **97 passed, 10 skipped** (seven existing foundation
  DB tests plus three new Task 3 DB tests; no disposable URL was supplied).
- `pnpm typecheck`: exit 0.
- The scoped ESLint command above: exit 0, no warnings.
- `pnpm test`: **1763 passed, 23 skipped**, 238 passing files and four skipped
  files; no failures.
- Parent-supplied synthetic fixtures were parsed from the approved temporary
  directory, without loading them into the Hub database: CSV recognized all
  seven Spanish headings and two rows; XLSX returned `Equipo`/`Altas` with no
  implicit selection, then read two rows after explicitly choosing `Equipo`.
- `graphify update .`: completed the AST update (5574 nodes). It reported no SQL
  extraction because `tree_sitter_sql` is unavailable and skipped HTML graph
  generation because the graph exceeds 5000 nodes. No graph tooling was installed
  or upgraded.

The environment reports Node 24.18.0 while the project declares Node 22.x; pnpm
prints that existing engine warning. Vitest also prints its existing Vite config
loader warning. Tests were not claimed to run under Node 22. `pnpm build` was not
run against the active parent-owned development server; build and actual browser
verification remain separate parent release checks.

### Parent verification and corrections, 2026-11-30

- Canonicalized recursively sorted object keys before preview hashing: PostgreSQL
  JSONB may reorder keys, so ordinary JSON serialization invalidated persisted
  previews even when their values were unchanged.
- `pnpm exec tsx scripts/verify-signature-database.ts`: **10 passed**, including
  persisted receipts, concurrent retries and stale-preview rejection. The harness
  applied 0083–0085 only to its disposable PostgreSQL container and removed it.
- Focused module/routes command: **100 passed, 10 skipped**; the skipped database
  cases were exercised separately by the disposable harness.
- Scoped ESLint, including `next.config.ts` and the database harness: exit 0.
- Added authorized, idempotent company bootstrap before directory loading and a
  regression test; corrected form payloads to omit never-selected companies.
- Kept `fontkit` external to Next server bundling after a browser-observed
  binary-table file URL failure.
- Browser confirmed manual creation, automatic numbering, editing to `00012`,
  company deactivation, keyboard checkbox toggling and duplicate-number rejection.
  Subsequent authenticated QA completed CSV preview/confirmation/commit: two
  synthetic records QA-SIG-A001/A002 were created with only SHADES links.
  XLSX required an explicit choice between Equipo and Altas; selecting Altas
  previewed only QA-SIG-A003. XLSX commit remains unverified: browser context
  later reset to about:blank during the check.
  At 390px viewport, document scrollWidth was 390px; review/directory tables
  scrolled within their own bounded containers. Screenshot was visually checked.
  This is a scoped overflow check, not full mobile/accessibility acceptance.
- The first production build exceeded its 120-second limit. The second build
  completed successfully, including TypeScript and all 49 static pages.
  A subsequent standalone `pnpm typecheck` also passed.
- Latest full `pnpm test`: **1764 passed, 23 skipped, 2 timed out** in event
  tests outside the signature module. Both files passed on an unchanged isolated
  rerun (**34 passed**). This does not establish a fully passing full-suite run;
  the timing failures remain recorded rather than hidden by longer timeouts.
- Independent review could not run because its provider reached a usage limit.

## Task 4 progress

- Approved scope is recorded in `docs/superpowers/plans/2026-11-30-signature-template-editor.md`.
- Added domain validation for signature/profile defaults, scene bounds, required
  background, and preview overflow; drafts are rejected before persistence.
- Added organization-scoped draft save, server preview with the canonical renderer,
  and append-only publication that archives the previous published version.
- Added the protected Templates route, draft/preview/publish actions, and an
  initial keyboard-oriented editor with numeric field controls. Existing
  premium selects are preserved.
- Production font upload remains intentionally disabled pending renderer process
  isolation. Live Storage provisioning remains outside this task.
- Focused Task 4 tests: **7 passed**; typecheck and scoped ESLint passed.
- Production build with Sentry upload disabled completed successfully: compiled
  in 35 seconds, TypeScript passed, and 50 static pages were generated.
- After correcting readable labels in the premium selectors and adding a named
  preview region, focused tests remained **7 passed**, typecheck and scoped
  ESLint passed, and the route loaded in the authenticated browser.
- The scoped axe audit still reports one pre-existing/global unlabeled theme
  toolbar button and contrast checks involving shared Hub styling; the new
  preview-region ARIA issue was removed. This is not a whole-Hub accessibility
  claim.
- Task 5 now has an authenticated administrator route at
  `/utilities/signatures/generation`: company filtering, cross-page selection,
  published-template gating, a 300-person cap, manual delivery by default, and
  explicit confirmation before enqueueing. The server revalidates the complete
  selection and freezes collaborator/template references in job snapshots.
- Disposable PostgreSQL verification now covers generation enqueueing,
  collaborator/item snapshots, template-version references, automatic-email
  constraints, and concurrent duplicate confirmation. The duplicate request
  returns the same `jobId` using a transaction-scoped PostgreSQL advisory lock;
  no migration was added.
- Final local workflow adds organization-scoped history at
  `/utilities/signatures/history` and detail/download routes. Manual PNG
  downloads render on demand from frozen item snapshots through the existing
  canonical renderer and authorized private-asset resolver; no email or cloud
  write occurs.
- Synthetic local QA collaborators (`qa-signature-*`) were removed after
  browser verification. No referenced generation items were deleted.
