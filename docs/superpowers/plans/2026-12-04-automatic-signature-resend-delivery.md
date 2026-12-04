# Automatic Signature Resend Delivery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `local-*` automatic signature delivery placeholder with one real email per completed external-request company line, containing all generated Firma/Perfil PNG artifacts.

**Architecture:** Keep the existing generation worker and notification transport boundaries. Add a server-only signature delivery service that claims one delivery per completed generation job, downloads organization-scoped artifacts, builds the Spanish email, sends through the existing `sendEmail` transport, and records the result in the existing `signature_deliveries` table. Trigger it only after the full job completes successfully.

**Tech Stack:** TypeScript, Next.js server actions/server modules, Drizzle PostgreSQL, Supabase Storage, existing Resend REST transport, Mailpit, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-signature-automatic-resend-delivery-design.md`

## Global Constraints

- Automatic delivery sends one email per external request company line.
- Firma and Perfil are attachments in the same email when both were requested.
- Manual delivery sends no automatic email.
- Production uses Resend; local development may use Mailpit through `EMAIL_TRANSPORT=mailpit`.
- Delivery occurs only after every generation item in the job completes successfully.
- Failed generation sends no email.
- Delivery failure does not undo generated artifacts.
- Do not expose private Storage URLs or Resend credentials to the client.
- Do not add a client-side Resend dependency or a new email SDK.
- Use the existing organization-scoped private asset service.

## Review Focus

- A job with both products must produce exactly one email with exactly two attachments; test in Task 3.
- A worker retry or concurrent completion must not send duplicate email; test in Task 2 and Task 4.
- A missing artifact must fail delivery without deleting completed artifacts; test in Task 3.
- A provider failure must persist a failed delivery and leave generation completed; test in Task 3.
- An automatic job for an external line must use that line's organization-scoped email, not client data or the requester email; test in Task 3.

---

### Task 1: Extend the existing email transport with Resend idempotency

**Files:**

- Modify: `src/modules/notifications/service.ts`
- Test: `src/modules/notifications/email-transport.test.ts`
- Modify: `src/modules/notifications/index.ts` only if the transport type needs to be exported

**Interfaces:**

- Consumes: Existing `sendEmail`, `sendViaResend`, and `ResendSendInput`.
- Produces: `sendEmail(input)` accepting optional `idempotencyKey?: string`, while preserving existing callers.

- [ ] **Step 1: Write the failing tests**

Add tests that assert:

- `sendViaResend` sends `Idempotency-Key` when `idempotencyKey` is present.
- The key is omitted when no key is supplied.
- `sendViaMailpit` remains compatible and does not require a Resend header.

- [ ] **Step 2: Run the focused transport tests**

Run:

```bash
pnpm exec vitest run src/modules/notifications/email-transport.test.ts
```

Expected: the new idempotency-header assertion fails before implementation.

- [ ] **Step 3: Implement the smallest transport change**

Add the optional field to the existing input type and map it to the `Idempotency-Key` HTTP header only in `sendViaResend`. Do not change the existing provider selection or response handling.

- [ ] **Step 4: Run the focused transport tests**

Expected: all transport tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/modules/notifications/service.ts src/modules/notifications/email-transport.test.ts src/modules/notifications/index.ts
git commit -m "feat: add email delivery idempotency"
```

### Task 2: Add pure signature email and delivery-state domain helpers

**Files:**

- Create: `src/modules/signatures/signature-delivery.ts`
- Test: `src/modules/signatures/signature-delivery.test.ts`

**Interfaces:**

- Produces `buildSignatureDeliveryEmail(input)` returning:

```ts
{
  subject: string;
  html: string;
  attachments: Array<{
    content: string;
    filename: string;
    content_type: "image/png";
  }>;
}
```

- Produces `signatureDeliveryIdempotencyKey(jobId: string): string`.
- The delivery service receives recipient data only from server-loaded input; there is no client-facing recipient API.

- [ ] **Step 1: Write failing pure tests**

Cover:

- One artifact creates one attachment.
- Firma + Perfil create one email with two attachments.
- The subject is `Tus archivos de firma están listos`.
- The collaborator name and product labels appear in HTML.
- Artifact bytes are base64 encoded.
- The idempotency key is stable for the same job and distinct for different jobs.

- [ ] **Step 2: Run tests and verify the expected failure**

Run:

```bash
pnpm exec vitest run src/modules/signatures/signature-delivery.test.ts
```

Expected: the new module/functions are missing.

- [ ] **Step 3: Implement the pure helpers**

Keep HTML escaping local to this module. Use the existing generated filenames and `image/png` attachment metadata. Do not include Storage URLs.

- [ ] **Step 4: Run the focused tests**

Expected: all pure delivery tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/modules/signatures/signature-delivery.ts src/modules/signatures/signature-delivery.test.ts
git commit -m "feat: build automatic signature delivery emails"
```

### Task 3: Implement organization-scoped delivery from completed artifacts

**Files:**

- Modify: `src/modules/signatures/signature-delivery.ts`
- Modify: `src/modules/signatures/db.ts` only if the existing delivery schema needs a narrowly scoped constraint/index
- Modify: `src/modules/signatures/index.ts`
- Test: `src/modules/signatures/signature-delivery.test.ts`
- Test: `src/modules/signatures/worker.test.ts` or a new integration-focused delivery test

**Interfaces:**

- Produces:

```ts
deliverCompletedSignatureJob(
  scope: AdminScope,
  jobId: string,
): Promise<{
  status: "skipped" | "submitted" | "failed";
  providerMessageId?: string;
  error?: string;
}>
```

- The service must use the existing `signatureDeliveries` table with `event = "email"` and a stable job-based idempotency key.

- [ ] **Step 1: Write failing service tests**

Use injected repository/storage/email dependencies or the project’s existing test harness to cover:

- An automatic completed job with Firma + Perfil sends one email to the external line email with two attachments.
- A manual job returns `skipped` and does not call email.
- A job with a missing artifact returns `failed`, records the error, and does not delete other artifacts.
- A provider failure records `failed` while leaving generated job/items completed.
- A second call after a successful delivery returns `skipped` without sending again.
- A different organization cannot read the job, line, or artifacts.

- [ ] **Step 2: Run the tests and verify they fail**

Run:

```bash
pnpm exec vitest run src/modules/signatures/signature-delivery.test.ts
```

Expected: `deliverCompletedSignatureJob` is missing or returns no delivery result.

- [ ] **Step 3: Implement the server-only delivery service**

Load the job, line, collaborator name, and completed job items with organization predicates. Return `skipped` for manual mode or an already successful delivery. Claim/create the delivery record before sending so concurrent workers cannot send two messages. Download each `artifactAssetId` through `readAsset`, build the email with Task 2, call `sendEmail` with the stable idempotency key, and update `signatureDeliveries` with `submitted`/`failed`, provider ID, timestamps, and error.

Keep generation completion independent from delivery failure. Do not mark generation failed when email delivery fails.

- [ ] **Step 4: Run focused delivery tests**

Expected: all delivery service tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/modules/signatures/signature-delivery.ts src/modules/signatures/db.ts src/modules/signatures/index.ts src/modules/signatures/signature-delivery.test.ts src/modules/signatures/worker.test.ts
git commit -m "feat: deliver completed signatures by email"
```

### Task 4: Trigger delivery only after successful job completion

**Files:**

- Modify: `src/modules/signatures/worker.ts`
- Modify: `src/modules/signatures/generation-progress.ts` only if the progress path finalizes jobs outside the worker
- Test: `src/modules/signatures/worker.test.ts`

**Interfaces:**

- Consumes: `deliverCompletedSignatureJob(scope, jobId)` from Task 3.
- Produces: a completed automatic job that attempts delivery exactly once after all items are completed.

- [ ] **Step 1: Add failing worker tests**

Cover:

- The final successful item triggers delivery only after no items remain pending/processing.
- A failed item never triggers delivery.
- A retry of the finalization path does not send another email.
- Manual jobs never invoke delivery.

- [ ] **Step 2: Run the focused worker tests**

Expected: delivery is not called by the current worker.

- [ ] **Step 3: Integrate the completion trigger**

After the worker updates the job to completed, invoke delivery for automatic email jobs. Keep the existing item/job status transitions intact and ensure delivery errors are captured rather than causing the worker to mark generation failed.

- [ ] **Step 4: Run worker and delivery tests**

```bash
pnpm exec vitest run src/modules/signatures/worker.test.ts src/modules/signatures/signature-delivery.test.ts
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/modules/signatures/worker.ts src/modules/signatures/generation-progress.ts src/modules/signatures/worker.test.ts
git commit -m "feat: trigger signature email after generation"
```

### Task 5: Expose delivery state and rename the setting

**Files:**

- Modify: `src/modules/signatures/settings.ts`
- Modify: `app/(protected)/utilities/signatures/settings/settings-screen.tsx`
- Modify: `src/modules/signatures/external-requests.ts`
- Modify: `app/(protected)/utilities/signatures/requests/request-inbox.tsx`
- Test: `src/modules/signatures/settings.test.ts`
- Test: `app/(protected)/utilities/signatures/requests/request-inbox.test.tsx`

**Interfaces:**

- `ExternalRequestInboxRow` gains server-owned delivery state for generated lines.
- UI displays generated-and-delivered versus generated-with-delivery-failure without exposing provider internals.

- [ ] **Step 1: Add failing UI/domain tests**

Cover:

- The setting displays `Automática por correo`, not `Automática local`.
- Manual mode remains selectable.
- A generated line with successful delivery shows the delivered state.
- A generated line with failed delivery shows an actionable delivery failure message.
- Existing generation status and per-company grouping remain unchanged.

- [ ] **Step 2: Run focused tests and verify the expected failure**

```bash
pnpm exec vitest run src/modules/signatures/settings.test.ts "app/(protected)/utilities/signatures/requests/request-inbox.test.tsx"
```

- [ ] **Step 3: Implement server-owned delivery state and UI labels**

Join/read delivery state by organization and generation job. Keep provider error details server-side or safely summarized. Add a delivery-only retry action that calls `deliverCompletedSignatureJob` for the existing completed job without regenerating artifacts. The retry must be available only for failed automatic email delivery and must preserve the stable job-based idempotency key.

- [ ] **Step 4: Run focused tests**

Expected: all settings and inbox tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/modules/signatures/settings.ts src/modules/signatures/external-requests.ts app/(protected)/utilities/signatures/settings/settings-screen.tsx app/(protected)/utilities/signatures/requests/request-inbox.tsx src/modules/signatures/settings.test.ts app/(protected)/utilities/signatures/requests/request-inbox.test.tsx
git commit -m "feat: show automatic signature delivery status"
```

### Task 6: Full verification and deployment readiness

**Files:**

- Modify: `.env.example` only if a required delivery variable is missing.
- Test: all affected tests.

- [ ] **Step 1: Run focused tests**

```bash
pnpm exec vitest run src/modules/notifications/email-transport.test.ts src/modules/signatures/signature-delivery.test.ts src/modules/signatures/worker.test.ts src/modules/signatures/settings.test.ts "app/(protected)/utilities/signatures/requests/request-inbox.test.tsx"
```

- [ ] **Step 2: Run project verification**

```bash
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm build
```

- [ ] **Step 3: Verify production configuration**

Confirm, without printing secret values:

- `RESEND_API_KEY` is present in the production runtime.
- `RESEND_FROM` uses a verified Resend sender domain.
- `EMAIL_TRANSPORT` is not `mailpit` in production.
- `signatures-private` exists and is private.

- [ ] **Step 4: Run a controlled production smoke test**

Use one test collaborator/address and verify:

- one email is accepted by Resend;
- it contains exactly the requested attachments;
- repeating the completion path does not send a second email;
- manual mode does not send.

- [ ] **Step 5: Update Graphify and record verification**

```bash
graphify update .
```

Record exact test results and deployment prerequisites in the final delivery note.
