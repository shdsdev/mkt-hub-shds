# External Signature Requests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a secure external request workflow for signatures and profile images, with multi-person/multi-company submissions, internal review, partial approval, corrections, generation, tracking, and configurable delivery.

**Architecture:** Add an organization-scoped request domain separate from existing collaborator and generation records. External forms write immutable request snapshots; internal review actions decide each person/company line and only then update collaborator records and create generation jobs. Company-specific collaborator data is modeled explicitly so one person can have different email, cargo, and phone per company without exposing current values externally.

**Tech Stack:** Next.js App Router, React, TypeScript, Drizzle ORM/PostgreSQL, existing signature generation/jobs, existing email provider, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-external-signature-requests-design.md`

## Global Constraints

- All request and review data is organization-scoped and protected by existing authorization/RLS patterns.
- External users never receive current collaborator data, match candidates, internal notes, or template choices.
- No employee number is required in the first version; existing employee-number storage must remain compatible with historical records.
- Each reviewable unit is one collaborator/person plus one company, with signature/profile product flags.
- Approval is partial: approved, pending, rejected, and correction-required lines may coexist in one request.
- Published templates remain the only source of designs.
- All public tokens, verification codes, corrections, generation, delivery, and state transitions are rate-limited, auditable, and idempotent.
- UI copy is Spanish and must cover loading, error, disabled, empty, keyboard-focus, and mobile states.

## Review Focus

- **A request containing duplicate or ambiguous emails must not silently link to an existing collaborator.** Test candidate classification and require an internal decision.
- **A collaborator with multiple companies must preserve different company-specific email/cargo/phone values.** Test approval and generation snapshots per company.
- **Partial approval must not regenerate or mutate already-generated lines.** Test mixed approved, pending, rejected, and correction-required lines.
- **A public tracking token must not reveal internal matches or current values.** Test the serialized external response and authorization failures.
- **Repeated submit, correction, generation, and delivery actions must be idempotent.** Test replayed request keys and delivery idempotency keys.

## File Map

- `src/modules/signatures/db.ts`: request, verification, company-profile, review, delivery, and configuration tables.
- `drizzle/0089_external_signature_requests.sql`: migration, indexes, constraints, nullable employee-number compatibility, and RLS policies.
- `src/modules/signatures/external-request-types.ts`: public/internal request DTOs and state unions.
- `src/modules/signatures/external-requests.ts`: validation, token/code lifecycle, matching, review transitions, and approval orchestration.
- `src/modules/signatures/external-request-repository.ts`: database reads/writes and transactions.
- `src/modules/signatures/company-profiles.ts`: company-specific collaborator data and legacy fallback migration behavior.
- `app/request/signatures/[token]/page.tsx`: public form and tracking entry point.
- `app/request/signatures/[token]/request-form.tsx`: multi-person/multi-company form.
- `app/request/signatures/[token]/tracking-view.tsx`: sanitized external status/correction view.
- `app/request/signatures/actions.ts`: public server actions for code verification, submit, correction, and tracking.
- `app/(protected)/utilities/signatures/requests/page.tsx`: internal request inbox.
- `app/(protected)/utilities/signatures/requests/request-inbox.tsx`: filters, status groups, and request detail.
- `app/(protected)/utilities/signatures/requests/review-panel.tsx`: per-company review, matching, correction, approval, and generation controls.
- `app/(protected)/utilities/signatures/requests/actions.ts`: authorized internal mutations.
- `app/(protected)/utilities/signatures/settings/settings-screen.tsx` and related settings actions: feature toggles, domains, products, notification defaults, and delivery defaults.
- Existing generation/email modules: reuse job creation, artifact rendering, and email delivery rather than creating a second generator.
- Tests colocated beside each module and route component.

---

### Task 1: Model company-specific collaborator data and request persistence

**Files:**
- Create: `drizzle/0089_external_signature_requests.sql`
- Modify: `src/modules/signatures/db.ts`
- Create: `src/modules/signatures/external-request-types.ts`
- Create: `src/modules/signatures/external-request-repository.ts`
- Create: `src/modules/signatures/external-request-repository.test.ts`
- Modify: `src/modules/signatures/collaborator-types.ts`
- Modify: `src/modules/signatures/collaborators.ts`

**Interfaces:**
- Produce `ExternalRequest`, `ExternalRequestPerson`, `ExternalRequestCompanyLine`, `ExternalRequestStatus`, `ExternalRequestLineStatus`, and `ExternalRequestProduct` types.
- Produce repository methods:
  - `createExternalRequest(input): Promise<{ requestId: string; trackingToken: string }>`
  - `getExternalRequestForReview(scope, requestId)`
  - `getExternalRequestForTracking(token)`
  - `updateRequestLine(...)`
  - `appendRequestDecision(...)`
  - `transitionExternalRequest(...)`
- Produce company-profile reads/writes used by matching and approval.

- [ ] Write failing repository tests for organization isolation, request/person/company-line persistence, duplicate email lines, decision history, and sanitized tracking reads.
- [ ] Write a migration test proving existing collaborators remain readable when `employee_number` is absent or legacy data has no company profile.
- [ ] Add a `signature_collaborator_company_profiles` table keyed by organization, collaborator, and company with email, cargo/catalog references, phone, extension, and revision.
- [ ] Add request tables for the request header, requester verification, people, company lines, review decisions, and delivery records; store immutable submitted snapshots.
- [ ] Make employee number nullable for new records while preserving historical values and replacing the unconditional uniqueness rule with a nullable-safe organization index.
- [ ] Add indexes for organization/status, tracking-token hash, requester email hash, request-line status, and matching email.
- [ ] Add RLS/policies and foreign keys for every organization-scoped relation.
- [ ] Implement repository transactions and DTO serialization without exposing current collaborator values in tracking responses.
- [ ] Run the repository and migration tests.
- [ ] Commit `feat: add external signature request persistence`.

### Task 2: Add configurable settings and authorized requester verification

**Files:**
- Modify: `src/modules/signatures/db.ts`
- Modify: `src/modules/signatures/settings.ts`
- Modify: `app/(protected)/utilities/signatures/settings/settings-screen.tsx`
- Modify: existing signature settings actions/tests
- Create: `src/modules/signatures/external-request-verification.ts`
- Create: `src/modules/signatures/external-request-verification.test.ts`
- Create: `app/request/signatures/actions.ts`

**Interfaces:**
- `getExternalRequestSettings(scope): Promise<ExternalRequestSettings>`
- `saveExternalRequestSettings(scope, input): Promise<void>`
- `requestVerificationCode(input): Promise<{ challengeId: string }>`
- `verifyRequesterCode(input): Promise<{ sessionToken: string }>`
- `requireExternalRequestSession(token): Promise<VerifiedRequesterSession>`

- [ ] Write failing tests for independent toggles: external requests, code verification, authorized domains, tracking links, admin email notices, requester notices, collaborator notices, available products, and default delivery destination.
- [ ] Write failing tests for code expiration, attempt limits, resend throttling, domain allow-list enforcement, and generic responses that do not reveal account existence.
- [ ] Extend organization settings with explicit defaults: verification on, authorized domains on, admin notices on, tracking on, requester destination default, and signature/profile product availability.
- [ ] Store authorized domains normalized and enforce them against the verified requester email only.
- [ ] Implement hashed, expiring verification challenges and opaque, revocable requester sessions; never store or log plaintext codes/tokens.
- [ ] Add public server actions that perform validation and rate limiting before any request data is accepted.
- [ ] Add settings controls with accessible descriptions and independent switches.
- [ ] Run verification/settings tests and targeted typecheck.
- [ ] Commit `feat: secure external requester verification`.

### Task 3: Build the public multi-person, multi-company form

**Files:**
- Create: `app/request/signatures/[token]/page.tsx`
- Create: `app/request/signatures/[token]/request-form.tsx`
- Modify: `app/request/signatures/actions.ts`
- Create: `app/request/signatures/[token]/request-form.test.tsx`
- Create: `src/modules/signatures/external-request-validation.ts`
- Create: `src/modules/signatures/external-request-validation.test.ts`

**Interfaces:**
- `validateExternalRequestInput(input, settings): ValidationResult`
- `submitExternalRequest(session, input): Promise<{ requestId: string; trackingToken: string }>`
- Public response contains only request status, requester-safe identifiers, and tracking token/link.

- [ ] Write failing validation tests for one or more people, multiple companies per person, required name/email/cargo, optional phone/extension, product flags, duplicate lines, unavailable products, inactive companies, and maximum batch size.
- [ ] Write component tests for add/remove person, add/remove company line, selecting signature/profile/both, mobile layout, keyboard focus, disabled submission, and validation errors.
- [ ] Implement the form with no collaborator search, no current-value hints, no template selector, and no employee-number requirement.
- [ ] Submit only after requester verification and server-side revalidation of every company/product/value.
- [ ] Create request snapshots transactionally and return a sanitized tracking link.
- [ ] Send one internal notification for a new request, respecting the admin email setting; keep panel visibility independent of email notifications.
- [ ] Run public form and validation tests.
- [ ] Commit `feat: add external signature request form`.

### Task 4: Implement internal inbox, matching, and review workflow

**Files:**
- Create: `app/(protected)/utilities/signatures/requests/page.tsx`
- Create: `app/(protected)/utilities/signatures/requests/request-inbox.tsx`
- Create: `app/(protected)/utilities/signatures/requests/review-panel.tsx`
- Create: `app/(protected)/utilities/signatures/requests/actions.ts`
- Create: `src/modules/signatures/external-request-review.ts`
- Create: `src/modules/signatures/external-request-review.test.ts`

**Interfaces:**
- `findExternalRequestMatches(scope, requestId): Promise<MatchResult[]>`
- `decideExternalRequestLine(scope, input): Promise<void>`
- `requestExternalCorrection(scope, input): Promise<void>`
- `approveExternalRequestLine(scope, input): Promise<{ collaboratorId: string; lineId: string }>`

- [ ] Write failing tests for exact email match, no match, multiple matches, match by a different company email, explicit new-person confirmation, and internal-only candidate details.
- [ ] Write failing tests for approve, reject, correction-required, pending, and partial request transitions.
- [ ] Implement matching as suggestions only; never auto-link by name or email when ambiguous.
- [ ] Implement review actions with optimistic-concurrency checks and append-only decision snapshots.
- [ ] On approval, upsert the company-specific profile and collaborator/company relationship; preserve approved values for future generations.
- [ ] Keep already approved/generated lines immutable while other lines are reviewed.
- [ ] Build the inbox with filters, status counts, line-level decisions, proposed/current comparison, internal notes, and clear disabled/loading/error states.
- [ ] Add authorized action tests for organization isolation and role checks.
- [ ] Run review service and component tests.
- [ ] Commit `feat: add internal request review workflow`.

### Task 5: Add correction and private external tracking

**Files:**
- Create: `app/request/signatures/[token]/tracking-view.tsx`
- Modify: `app/request/signatures/[token]/page.tsx`
- Modify: `app/request/signatures/actions.ts`
- Modify: `src/modules/signatures/external-requests.ts`
- Create: `app/request/signatures/[token]/tracking-view.test.tsx`

**Interfaces:**
- `getTrackingView(session): Promise<ExternalTrackingView>`
- `submitExternalCorrections(session, input): Promise<void>`

- [ ] Write failing tests proving the external view contains only person/company/product line states and correction observations.
- [ ] Write failing tests proving current values, match candidates, internal notes, admin identity, and other requests are absent.
- [ ] Implement code re-verification before tracking access and correction submission.
- [ ] Allow edits only for lines in `correction_required`; reject edits to approved, generated, rejected, or pending lines.
- [ ] Reopen corrected lines for review without duplicating people, company lines, or requests.
- [ ] Notify the internal inbox/admin email once per correction resubmission when enabled.
- [ ] Run tracking and correction tests.
- [ ] Commit `feat: add private request tracking and corrections`.

### Task 6: Integrate partial approval with existing generation

**Files:**
- Modify: `src/modules/signatures/generation.ts`
- Modify: existing generation actions/types/tests
- Create: `src/modules/signatures/external-request-generation.ts`
- Create: `src/modules/signatures/external-request-generation.test.ts`
- Modify: existing generation screen only where request-origin jobs need visibility

**Interfaces:**
- `previewExternalRequestGeneration(scope, input): Promise<GenerationPreview>`
- `enqueueExternalRequestGeneration(scope, input): Promise<{ jobId: string; lineIds: string[] }>`

- [ ] Write failing tests for signature-only, profile-only, both products, multiple companies, missing published template, mixed approved/pending/rejected lines, and repeated generation requests.
- [ ] Build generation snapshots from approved company-specific profiles and published template versions.
- [ ] Reuse the existing signature job/job-item renderer and idempotency locking; do not create a second artifact generator.
- [ ] Mark only successfully queued lines as generation-pending and leave other lines untouched.
- [ ] Move lines through generating/generated/failed states based on existing job outcomes.
- [ ] Prevent generation for any line not approved or for a product without a published company template.
- [ ] Add request provenance to job snapshots so the inbox and audit trail can link generated artifacts back to the request line.
- [ ] Run generation integration tests with transaction and replay coverage.
- [ ] Commit `feat: generate approved external request lines`.

### Task 7: Add selectable delivery and recipient-safe notifications

**Files:**
- Create: `src/modules/signatures/external-request-delivery.ts`
- Create: `src/modules/signatures/external-request-delivery.test.ts`
- Modify: `app/(protected)/utilities/signatures/requests/review-panel.tsx`
- Modify: existing signature delivery/email modules
- Modify: `src/modules/signatures/db.ts` if delivery metadata requires additional columns

**Interfaces:**
- `previewExternalRequestDelivery(scope, input): Promise<DeliveryPreview>`
- `deliverExternalRequestArtifacts(scope, input): Promise<DeliveryResult>`

- [ ] Write failing tests for download-only, email-only, and download-plus-email.
- [ ] Write failing tests for requester-only, collaborators-only, and both recipients.
- [ ] Verify each collaborator receives only their own company/product artifacts and that requester delivery excludes pending/rejected lines.
- [ ] Implement a confirmation preview listing recipients, companies, products, and files before dispatch.
- [ ] Reuse existing email provider and delivery records with idempotency keys; support retrying failed recipients without duplicating successful sends.
- [ ] Store delivery snapshots and expose delivery status internally and in the sanitized tracking view.
- [ ] Add requester and collaborator email notices only when their independent settings are enabled.
- [ ] Run delivery and retry tests.
- [ ] Commit `feat: deliver external request artifacts`.

### Task 8: Complete audit, route protection, and end-to-end verification

**Files:**
- Modify: existing audit/event helpers and notification templates
- Modify: `src/modules/signatures/index.ts`
- Create or extend integration tests for the complete request flow
- Modify: documentation for configuration and operational behavior

- [ ] Write an integration test covering verify requester → submit two people/two companies → match → approve one line → correct one line → generate → deliver to both.
- [ ] Test replayed public submit, correction, generation, and delivery actions for idempotence.
- [ ] Test expired/revoked tracking tokens and organization boundary violations.
- [ ] Add audit events for every state transition and administrative decision.
- [ ] Add operational errors for missing templates, unavailable companies, disabled external requests, and delivery failures.
- [ ] Run `pnpm typecheck`, targeted ESLint, all signature tests, the full test suite, and `pnpm build` sequentially.
- [ ] Run database verification against a disposable PostgreSQL instance and document any unrelated pre-existing failure.
- [ ] Run `graphify update .` and inspect only task-owned changes.
- [ ] Commit `test: verify external signature request workflow`.

## Execution Order

Tasks 1 and 2 establish persistence and security. Task 3 can begin after Task 2. Tasks 4 and 5 depend on the request DTOs and public workflow. Task 6 depends on company profiles and review decisions. Task 7 depends on generated artifacts. Task 8 is the final integration and delivery gate.

## Deferred Decisions

- Employee-number capture remains optional until the organization has a reliable source of employee numbers.
- WhatsApp delivery is not added by this plan; the existing delivery abstraction remains available for a future channel.
- Automatic approval is intentionally excluded; every line requires internal review.
