# Signature Directory Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Separate collaborator names, centralize catalog/company administration in Settings, and convert collaborator creation/editing into an accessible modal.

**Architecture:** Keep the existing organization-scoped collaborator service as the domain boundary. Add nullable split-name persistence with a canonical normalizer, extend the existing Settings actions for catalogs and companies, and keep the collaborator page focused on directory operations and selection.

**Tech Stack:** Next.js 16, React, TypeScript, Drizzle/PostgreSQL, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-signature-directory-management-design.md`

## Global Constraints

- Preserve organization-scoped authorization and historical collaborator-company links.
- Keep `fullName` available for existing records, imports, previews, and historical snapshots.
- Do not rewrite published signature versions or generated artifacts.
- Normalize names in both the UI and domain service; the server remains authoritative.
- Preserve accessible focus, keyboard, disabled, error, and responsive states.

## Review Focus

- Names with accents and multiple spaces must normalize without losing Unicode characters — covered by the name-normalization unit tests.
- Legacy collaborators with only `fullName` must remain editable — covered by migration/service compatibility tests.
- Duplicate company codes and catalog names must remain organization-scoped and rejected — covered by service tests.
- Closing the modal during a pending save must not submit twice or lose focus — covered by the modal component test.
- Inactive companies/catalog entries must not become selectable for new collaborators — covered by collaborator form tests.

### Task 1: Split collaborator names and canonical normalization

**Files:**
- Create: `src/modules/signatures/name-normalization.ts`
- Test: `src/modules/signatures/name-normalization.test.ts`
- Modify: `src/modules/signatures/collaborator-types.ts`
- Modify: `src/modules/signatures/collaborators.ts`
- Modify: `src/modules/signatures/imports.ts`
- Create: `drizzle/0087_signature_collaborator_names.sql`
- Modify: `src/modules/signatures/db.ts`

- [x] Write failing tests for Unicode title casing, whitespace trimming, optional maternal surname, full-name generation, and legacy full-name input.
- [x] Run focused tests and confirm the expected failures.
- [x] Implement `normalizePersonName(value: string): string` and `composeFullName(givenName, paternalSurname, maternalSurname?)`.
- [x] Add nullable database columns and update domain input/output types.
- [x] Backfill safe first/second words without changing ambiguous legacy `fullName` values.
- [x] Normalize names in `writeCollaborator` and import mapping while preserving `fullName` compatibility.
- [x] Run focused tests, typecheck, and lint.

### Task 2: Company administration in Settings

**Files:**
- Create or modify: `src/modules/signatures/companies.ts`
- Test: `src/modules/signatures/companies.test.ts`
- Modify: `app/(protected)/utilities/signatures/settings/actions.ts`
- Modify: `app/(protected)/utilities/signatures/settings/settings-screen.tsx`
- Modify: `app/(protected)/utilities/signatures/settings/page.tsx`

- [x] Write failing tests for organization-scoped company creation, duplicate code rejection, inactive-company display, and successful creation.
- [x] Implement the authorized company service and server action.
- [x] Add a Settings section with a compact company form and existing-company list.
- [x] Add catalog management sections for positions and departments, reusing `createCatalog` and preserving duplicate protection.
- [x] Run focused tests and typecheck.

### Task 3: Remove catalog creation from collaborator form

**Files:**
- Modify: `app/(protected)/utilities/signatures/collaborators/collaborators-screen.tsx`
- Modify: `app/(protected)/utilities/signatures/collaborators/actions.ts`
- Test: `app/(protected)/utilities/signatures/collaborators/collaborators-screen.test.tsx`

- [x] Add failing assertions that the collaborator form contains position/department selectors but no catalog-creation controls.
- [x] Remove inline catalog creation state and action usage.
- [x] Keep active catalog filtering and existing selection behavior.
- [x] Add a Settings navigation link instead of the “Configuración · Próximamente” placeholder.
- [x] Run the focused component tests.

### Task 4: Accessible collaborator modal

**Files:**
- Create: `app/(protected)/utilities/signatures/collaborators/collaborator-dialog.tsx`
- Modify: `app/(protected)/utilities/signatures/collaborators/collaborators-screen.tsx`
- Test: `app/(protected)/utilities/signatures/collaborators/collaborator-dialog.test.tsx`

- [x] Write failing tests for opening New/Edit, dialog labeling, Escape/cancel close, pending submit state, and focus restoration.
- [x] Implement the dialog wrapper using native `<dialog>` support with a jsdom fallback.
- [x] Move the existing form content into the dialog while preserving server action behavior and error focus.
- [x] Ensure the trigger button regains focus after close and no duplicate form remains in the page.
- [x] Run focused component tests, lint, and typecheck.

### Task 5: Full verification

- [x] Run the full Vitest suite with controlled workers.
- [x] Run the PostgreSQL signature database harness.
- [x] Run `pnpm lint`.
- [x] Run `pnpm typecheck`.
- [x] Run `pnpm build`.
- [x] Run `git diff --check`.
- [ ] Run browser QA for name capitalization, Settings company/catalog management, modal keyboard flow, and collaborator association (blocked by the local browser session being unauthenticated).

## Verification Evidence

- Focused collaborator/name/company tests: passed.
- Full controlled suite: 1816 passed, 26 skipped.
- PostgreSQL signature harness: 13/13 passed, including migration `0087_signature_collaborator_names.sql`.
- `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `git diff --check`: passed.
