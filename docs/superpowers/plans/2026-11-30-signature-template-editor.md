# Signature Template Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add administrator-only draft, preview, validation, and publication workflows for one versioned signature/profile template per company and product.

**Architecture:** Keep template business rules in `src/modules/signatures/templates.ts`, using the existing organization-scoped repository and `TemplateScene` renderer contract. Persist drafts and immutable published versions through the existing template/version tables; expose server actions and a focused editor UI only after the domain behavior is covered.

**Tech Stack:** Next.js 16.3.4 App Router, React 19, TypeScript, Drizzle/PostgreSQL, existing Sharp/fontkit renderer, Vitest, existing Hub Select/Button/Input/Checkbox components.

**Spec:** `C:\Users\javier.enriquez\.opencode\plan\2026-11-30-signature-generator-design.md`, sections 45–63.

## Global Constraints

- All operations require an active administrator and organization-scoped queries.
- Each company has one published signature template and one published profile template, with historical versions.
- A template is a clean JPG/PNG/SVG background with positioned text fields, not a complete design editor.
- Long text is never silently truncated or automatically shrunk; affected preview/publication is blocked.
- Publishing never regenerates or sends existing artifacts.
- Do not enable production font uploads or live Supabase Storage changes in this task.
- Preserve existing premium dropdowns, checkbox animations, focus states, responsive behavior, and professional Spanish UI copy.

## Review Focus

- Concurrent publication must leave at most one published version per company/product; test the database constraint/service retry path.
- Draft edits must not mutate published definitions or historical asset references; test deep-copy/version immutability.
- Cross-organization company/template IDs must be rejected; test authorization before every read/write.
- Invalid dimensions, missing required fields, out-of-canvas fields, and overflow must block preview/publication with actionable issues.
- A background/font asset used by a published version must remain protected from deletion; test reference checks before adding any delete UI.

## File Map

- Create `src/modules/signatures/templates.ts`: pure validation, draft/publish orchestration, immutable version contracts.
- Create `src/modules/signatures/templates.test.ts`: pure validation and service contract tests.
- Modify `src/modules/signatures/index.ts`: export the public template interfaces only.
- Modify `src/modules/signatures/db.ts` only if repository queries need a focused helper; do not redesign existing tables.
- Create `app/(protected)/utilities/signatures/templates/page.tsx`: administrator-protected server entry.
- Create `app/(protected)/utilities/signatures/templates/templates-screen.tsx`: client editor and version state.
- Create `app/(protected)/utilities/signatures/templates/actions.ts`: validated server actions.
- Create `app/(protected)/utilities/signatures/templates/loading.tsx` and `error.tsx`: route states.
- Create `app/(protected)/utilities/signatures/templates/templates-screen.test.tsx`: editor behavior and accessibility-oriented interaction tests.
- Modify `app/(protected)/utilities/signatures/layout.tsx` or navigation only if the existing section route needs the templates link.
- Create a migration only if the current schema cannot represent required draft/version data; do not apply any new migration without explicit approval.

---

### Task 1: Template domain validation and immutable version contracts

**Files:**
- Create: `src/modules/signatures/templates.ts`
- Test: `src/modules/signatures/templates.test.ts`
- Modify: `src/modules/signatures/index.ts`

**Interfaces:**
- `validateTemplateDraft(input: TemplateDraftInput): ValidatedTemplateDraft`
- `saveTemplateDraft(scope: AdminScope, input: TemplateDraftInput): Promise<TemplateDraft>`
- `previewTemplate(scope: AdminScope, draftId: string, collaboratorId: string): Promise<RenderResult>`
- `publishTemplate(scope: AdminScope, draftId: string): Promise<PublishedTemplateVersion>`

- [ ] Write failing tests for the exact default dimensions: signature `400 × 100`, profile `1080 × 1080`.
- [ ] Write failing tests for required fields, integer positive dimensions, field bounds, valid color/alignment, and missing asset IDs.
- [ ] Write failing tests proving draft updates do not mutate a prior published definition or its asset references.
- [ ] Write failing tests proving a collaborator/template from another organization is rejected.
- [ ] Run `pnpm exec vitest run src/modules/signatures/templates.test.ts` and confirm failures are caused by missing template behavior.
- [ ] Implement pure validation and repository-backed draft save with organization/admin checks.
- [ ] Implement preview by resolving authorized assets and passing the canonical scene plus collaborator values to `renderScene`; return renderer issues without shrinking/truncating text.
- [ ] Implement publication as an append-only version increment with one published row per template/product; translate uniqueness races into a reviewable error.
- [ ] Export only stable public types/functions through `src/modules/signatures/index.ts`.
- [ ] Run focused tests and confirm the full template test file passes.

### Task 2: Server actions and template route shell

**Files:**
- Create: `app/(protected)/utilities/signatures/templates/page.tsx`
- Create: `app/(protected)/utilities/signatures/templates/actions.ts`
- Create: `app/(protected)/utilities/signatures/templates/loading.tsx`
- Create: `app/(protected)/utilities/signatures/templates/error.tsx`
- Modify: existing signature navigation only if needed
- Test: `app/(protected)/utilities/signatures/templates/page.test.tsx`

**Interfaces:**
- Actions must return `{ ok: true, data } | { ok: false, error }`.
- Every action calls `requireSignatureAdmin()` and validates UUIDs/payloads before domain calls.

- [ ] Write failing tests for unauthenticated/non-admin rejection, malformed IDs, and successful organization-scoped loading.
- [ ] Run the page/action tests and confirm the expected failures.
- [ ] Implement server actions for load/save draft, preview, and publish; do not accept arbitrary asset URLs.
- [ ] Implement the protected route with explicit empty, loading, and error states.
- [ ] Add the templates section link while leaving Generations and Configuration visibly unavailable.
- [ ] Run route/action tests and the relevant existing signature route tests.

### Task 3: Focused editor UI and preview interaction

**Files:**
- Create: `app/(protected)/utilities/signatures/templates/templates-screen.tsx`
- Test: `app/(protected)/utilities/signatures/templates/templates-screen.test.tsx`

**Interfaces:**
- Props contain companies, available assets, collaborator preview choices, and existing draft/version summaries.
- Editor emits numeric field changes, drag updates, draft save, preview, and publish requests through server actions.

- [ ] Write failing component tests for company/product selection, field selection, numeric position edits, draft save, preview errors, and publish confirmation.
- [ ] Run the component tests and confirm the intended failures.
- [ ] Implement a restrained editor: preview canvas, field list, numeric X/Y/width/height controls, font/size/color/alignment controls, and asset selectors.
- [ ] Implement drag updates as bounded scene changes; keep numeric inputs as the keyboard-accessible source of truth.
- [ ] Preserve existing Select and Checkbox components; do not introduce native selects or replace checkbox styling.
- [ ] Add visible status text for draft, preview issues, publish success, loading, disabled, and stale-version states.
- [ ] Add square/circular profile preview framing and a warning when fields leave the circular safe area.
- [ ] Run component tests and verify the route at desktop and 390px widths using the existing browser session if it remains available.

### Task 4: Full verification and documentation

**Files:**
- Modify: `docs/SIGNATURE_GENERATOR.md` or the existing signature docs
- Modify: external execution ledger under `C:\Users\javier.enriquez\.opencode\plan\`

- [ ] Run `pnpm exec vitest run src/modules/signatures/templates.test.ts "app/(protected)/utilities/signatures/templates"`.
- [ ] Run `pnpm exec eslint src/modules/signatures app/(protected)/utilities/signatures`.
- [ ] Run `pnpm typecheck` sequentially after any build.
- [ ] Run `pnpm build` with Sentry upload disabled and record the exact result.
- [ ] Run the disposable database harness if template persistence tests require schema verification; never fall back to the application database.
- [ ] Record remaining limitations: production font isolation, live private Storage provisioning, and any browser checks not completed.
- [ ] Do not mark Task 4 complete until all focused tests pass and any full-suite failures are documented with exact evidence.
