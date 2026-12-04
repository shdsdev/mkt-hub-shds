# Signature Settings and Template Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add safe deletion for unused signature configuration, retain only the latest draft, allow published template deletion, and move saved templates below the editor controls.

**Architecture:** Keep dependency enforcement in server-side signature services and expose narrow server actions to the UI. Use organization-scoped queries and transactions for company/catalog/template mutations. Keep generated artifacts independent from template-version deletion.

**Tech Stack:** TypeScript, Next.js server actions, Drizzle PostgreSQL, React, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-signature-settings-and-template-cleanup-design.md`

## Global Constraints

- Block deletion when companies, positions, or areas are referenced.
- Preserve published versions when saving drafts.
- Keep one retained draft per company/product.
- Published template deletion must not delete generated artifacts.
- All server operations must be organization-scoped.
- UI errors and confirmation copy are Spanish.

---

### Task 1: Add server-side company and catalog deletion services

**Files:**

- Modify: `src/modules/signatures/companies.ts`
- Modify: `src/modules/signatures/collaborators.ts` or the catalog service location used by settings
- Modify: `src/modules/signatures/db.ts` only if a narrow query helper is needed
- Tests: existing companies/catalog/collaborator service tests

**Interfaces:**

- Add organization-scoped operations equivalent to:

```ts
deleteCompany(scope: AdminScope, companyId: string): Promise<void>
deleteCatalogEntry(scope: AdminScope, kind: CatalogKind, entryId: string): Promise<void>
```

- [ ] **Step 1: Write failing tests**

Cover successful deletion of unused records, rejection when company records are referenced, rejection when a catalog value is used by collaborator profiles, and rejection across organizations.

- [ ] **Step 2: Run focused tests and verify failure**

```bash
pnpm exec vitest run src/modules/signatures/companies.test.ts src/modules/signatures/collaborators.test.ts
```

- [ ] **Step 3: Implement transactional dependency checks**

Check references before deletion and return Spanish `SignatureError` messages that identify the blocking category. Never cascade into collaborators, jobs, templates, or generated artifacts.

- [ ] **Step 4: Run focused tests**

Expected: all deletion tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/modules/signatures/companies.ts src/modules/signatures/collaborators.ts src/modules/signatures/db.ts src/modules/signatures/companies.test.ts src/modules/signatures/collaborators.test.ts
git commit -m "feat: protect signature configuration deletion"
```

### Task 2: Wire company and catalog deletion actions into settings

**Files:**

- Modify: `app/(protected)/utilities/signatures/settings/actions.ts`
- Modify: `app/(protected)/utilities/signatures/settings/settings-screen.tsx`
- Tests: `app/(protected)/utilities/signatures/settings/settings-screen.test.tsx`

- [ ] **Step 1: Write failing component/action tests**

Cover delete buttons for companies, positions, and areas; successful removal; Spanish dependency errors; disabled/pending states; and confirmation before destructive actions.

- [ ] **Step 2: Run focused tests and verify failure**

```bash
pnpm exec vitest run "app/(protected)/utilities/signatures/settings/settings-screen.test.tsx"
```

- [ ] **Step 3: Implement server actions and UI**

Use the existing settings action patterns, revalidate the settings and collaborator routes, keep delete controls keyboard accessible, and render dependency errors beside the relevant list.

- [ ] **Step 4: Run focused tests**

Expected: settings tests pass.

- [ ] **Step 5: Commit**

```bash
git add app/(protected)/utilities/signatures/settings/actions.ts app/(protected)/utilities/signatures/settings/settings-screen.tsx app/(protected)/utilities/signatures/settings/settings-screen.test.tsx
git commit -m "feat: add signature settings deletion controls"
```

### Task 3: Retain only the latest draft and delete published versions

**Files:**

- Modify: `src/modules/signatures/templates.ts`
- Modify: `app/(protected)/utilities/signatures/templates/actions.ts`
- Modify: `src/modules/signatures/index.ts`
- Tests: `src/modules/signatures/templates.test.ts`
- Tests: `src/modules/signatures/templates.integration.test.ts`

**Interfaces:**

- Add:

```ts
deletePublishedTemplateVersion(scope: AdminScope, versionId: string): Promise<void>
```

- [ ] **Step 1: Write failing tests**

Cover saving multiple drafts leaves exactly one draft per company/product, saving a draft preserves published versions, deleting a published version succeeds without deleting artifacts/jobs, and cross-organization version IDs fail.

- [ ] **Step 2: Run focused tests and verify failure**

```bash
pnpm exec vitest run src/modules/signatures/templates.test.ts src/modules/signatures/templates.integration.test.ts
```

- [ ] **Step 3: Implement latest-draft cleanup**

Keep the current draft update behavior and, in the same transaction, remove or archive all older draft rows for that template. Do not touch published or archived rows.

- [ ] **Step 4: Implement published deletion**

Validate organization ownership and `status = "published"`, then delete only the version row. Do not delete `signatureAssets`, `signatureJobs`, `signatureJobItems`, or generated artifacts.

- [ ] **Step 5: Run focused tests**

Expected: template lifecycle tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/modules/signatures/templates.ts app/(protected)/utilities/signatures/templates/actions.ts src/modules/signatures/index.ts src/modules/signatures/templates.test.ts src/modules/signatures/templates.integration.test.ts
git commit -m "feat: manage signature template versions"
```

### Task 4: Add published deletion controls and move saved templates below the editor

**Files:**

- Modify: `app/(protected)/utilities/signatures/templates/templates-screen.tsx`
- Tests: `app/(protected)/utilities/signatures/templates/templates-screen.test.tsx`

- [ ] **Step 1: Write failing UI tests**

Cover the delete action for published versions, confirmation and pending/error states, refresh after deletion, latest-draft display, and the saved-template container appearing after the editable configuration controls.

- [ ] **Step 2: Run focused tests and verify failure**

```bash
pnpm exec vitest run "app/(protected)/utilities/signatures/templates/templates-screen.test.tsx"
```

- [ ] **Step 3: Implement UI changes**

Render delete controls only for published entries, call the server action with the version ID, keep drafts editable, and move the saved-template section below the name/background/field controls without changing selection behavior.

- [ ] **Step 4: Run focused tests**

Expected: template screen tests pass.

- [ ] **Step 5: Commit**

```bash
git add app/(protected)/utilities/signatures/templates/templates-screen.tsx app/(protected)/utilities/signatures/templates/templates-screen.test.tsx
git commit -m "feat: improve signature template maintenance UI"
```

### Task 5: Full verification

- [ ] **Step 1: Run focused tests**

```bash
pnpm exec vitest run src/modules/signatures/companies.test.ts src/modules/signatures/collaborators.test.ts src/modules/signatures/templates.test.ts src/modules/signatures/templates.integration.test.ts "app/(protected)/utilities/signatures/settings/settings-screen.test.tsx" "app/(protected)/utilities/signatures/templates/templates-screen.test.tsx"
```

- [ ] **Step 2: Run project checks**

```bash
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm build
```

- [ ] **Step 3: Update Graphify**

```bash
graphify update .
```
