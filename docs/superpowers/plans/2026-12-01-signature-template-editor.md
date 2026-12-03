# Signature Template Editor UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the signature template editor with direct manipulation, field management, safe asset deletion, and organization-scoped settings.

**Architecture:** Keep `TemplateScene` as the canonical persisted model. Extract pure geometry and field-availability helpers from the client screen, then compose them into a pointer/keyboard editor. Add server-side asset reference checks and reuse `signatureSettings` for the new settings route.

**Tech Stack:** Next.js 16, React, TypeScript, Drizzle PostgreSQL, existing shadcn-style UI, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-signature-template-editor-design.md`

## Global Constraints

- The preview is the primary editing surface.
- Existing numeric controls remain available for precise editing.
- New fields come only from `fullName`, `employeeNumber`, `email`, `position`, `department`, `phone`, and `companyName`.
- A field may appear at most once in a scene.
- Published-template references are never broken by asset deletion.
- All server actions are administrator-only and organization-scoped.
- Published-version immutability remains unchanged.
- Automatic delivery remains local/simulated.

## Review Focus

- Pointer coordinates must clamp correctly when the preview is resized responsively.
- Touch dragging must not scroll the page while moving a field.
- Keyboard movement and numeric editing must remain usable without a pointer.
- Duplicate and removed fields must not survive save/reload.
- Asset deletion must refuse cross-organization IDs and referenced assets.

---

### Task 1: Geometry and field-state helpers

**Files:**
- Create: `src/modules/signatures/editor-geometry.ts`
- Create: `src/modules/signatures/editor-geometry.test.ts`
- Create: `src/modules/signatures/editor-fields.ts`
- Create: `src/modules/signatures/editor-fields.test.ts`
- Modify: `src/modules/signatures/index.ts`

**Interfaces:**
- `canvasPoint(eventPoint, canvasRect, scene): { x: number; y: number }`
- `moveTextField(field, delta, scene): TextField`
- `resizeTextField(field, edge, delta, scene): TextField`
- `availableFieldKeys(fields): FieldKey[]`
- `addTextField(scene, key, defaults): TemplateScene`
- `removeTextField(scene, fieldId): TemplateScene`

- [x] Write failing tests for responsive coordinate conversion, movement/resize clamping, duplicate prevention, available-field calculation, add, and remove.
- [x] Run the focused tests and confirm they fail because the helpers do not exist.
- [x] Implement pure helpers with scene-boundary clamping and minimum dimensions.
- [x] Run focused tests and confirm all pass.
- [x] Run typecheck and scoped ESLint.

### Task 2: Direct manipulation editor

**Files:**
- Create: `app/(protected)/utilities/signatures/templates/scene-editor.tsx`
- Modify: `app/(protected)/utilities/signatures/templates/templates-screen.tsx`
- Create: `app/(protected)/utilities/signatures/templates/scene-editor.test.tsx`

**Interfaces:**
- `SceneEditor({ scene, selectedFieldId, onSceneChange, onSelectField }): JSX.Element`
- `SceneEditor` consumes the geometry and field helpers from Task 1.

- [x] Write failing component tests for selecting a field, dragging it, keyboard movement, and adding/removing fields.
- [x] Implement pointer/touch dragging with `setPointerCapture`, responsive scale conversion, and `touch-action: none` only on draggable fields.
- [x] Add visible selection outline, resize handles, and a `+ Agregar campo` control.
- [x] Keep the numeric sidebar synchronized with the same scene state.
- [x] Run component tests, typecheck, and ESLint.

### Task 3: Asset accordion and safe deletion

**Files:**
- Modify: `src/modules/signatures/assets.ts`
- Modify: `src/modules/signatures/index.ts`
- Create: `src/modules/signatures/asset-deletion.test.ts`
- Create: `app/(protected)/utilities/signatures/templates/asset-actions.ts`
- Modify: `app/(protected)/utilities/signatures/templates/asset-upload.tsx`
- Create: `app/(protected)/utilities/signatures/templates/asset-list.tsx`

**Interfaces:**
- `deleteAsset(scope, assetId): Promise<void>`
- `getAssetDeletionBlocker(scope, assetId): Promise<"draft" | "published" | undefined>`
- `AssetList({ assets, onDeleted }): JSX.Element`

- [x] Write failing service tests for organization isolation, missing assets, draft references, published references, and successful deletion.
- [x] Implement reference checks against template versions before deleting metadata or private Storage bytes.
- [x] Implement the server action with confirmation-safe error messages and path revalidation.
- [x] Replace the flat asset list with an accordion containing background/font groups and delete controls.
- [x] Run service tests, disposable PostgreSQL verification, typecheck, and ESLint.

### Task 4: Signature settings

**Files:**
- Create: `src/modules/signatures/settings.ts`
- Create: `src/modules/signatures/settings.test.ts`
- Create: `app/(protected)/utilities/signatures/settings/page.tsx`
- Create: `app/(protected)/utilities/signatures/settings/settings-screen.tsx`
- Create: `app/(protected)/utilities/signatures/settings/actions.ts`
- Modify: signature-generator navigation components.

**Interfaces:**
- `getSignatureSettings(scope): Promise<SignatureSettings>`
- `updateSignatureSettings(scope, input): Promise<SignatureSettings>`
- `SignatureSettingsInput = { defaultDeliveryMode; defaultChannel; maxBatchSize }`

- [x] Write failing tests for defaults, organization scoping, batch limits, and automatic-channel validation.
- [x] Implement organization-scoped reads and updates using `signatureSettings`.
- [x] Add the settings page with accessible labels, field errors, save status, and local-delivery explanation.
- [x] Replace “Configuración · Próximamente” links with the settings route.
- [x] Run focused tests, typecheck, ESLint, and browser settings QA.

### Task 5: Full verification

**Files:**
- Modify: `docs/signature-storage-foundation.md`
- Modify: `docs/superpowers/plans/2026-12-01-signature-template-editor.md`

- [x] Run the full signature module test suite.
- [x] Run the disposable PostgreSQL harness.
- [x] Run typecheck, ESLint, production build, and `git diff --check`.
- [x] Perform browser QA for keyboard movement, add/remove fields, asset accordion/deletion UI, and settings persistence.
- [x] Document verification evidence and any explicitly deferred production behavior.

## Verification Evidence

- `pnpm exec vitest run src/modules/signatures`: 117 passed, 13 skipped.
- `pnpm exec tsx scripts/verify-signature-database.ts`: 13 integration tests passed in a disposable PostgreSQL container.
- `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `git diff --check`: passed.
- Browser QA confirmed template navigation, available-field addition, keyboard movement, asset accordions, and settings persistence. Pointer drag/resize logic is covered by the pure geometry tests and uses responsive coordinate conversion with pointer capture.
- Automatic production delivery and production font registration remain intentionally deferred; local delivery remains simulated.
