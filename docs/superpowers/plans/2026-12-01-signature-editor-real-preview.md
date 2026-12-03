# Signature Editor Real Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the signature template editor explain missing prerequisites, preview real collaborator values with the selected font, detect text overflow, and enable server preview after saving.

**Architecture:** Keep `TemplateScene` as the persisted model. Add pure preview-value and overflow helpers, use the existing private asset route to load fonts in the client preview, and keep server-rendered preview as the authoritative output after saving.

**Tech Stack:** Next.js 16, React, TypeScript, Vitest, existing signature renderer and private asset route.

**Spec:** User-approved design in the conversation: real collaborator text, selected font, overflow feedback, clear missing-requirement messages, and rendered preview after saving.

## Global Constraints

- Preserve `TemplateScene` as the canonical persisted model.
- Do not expose private assets publicly; load them through the authenticated asset route.
- Keep server-side validation authoritative.
- Preserve direct drag/resize and the existing width, height, and font-size controls.
- Preview requires a collaborator, and automatically saves the current scene when no draft exists or the scene has changed.

## Review Focus

- No fonts available: save must identify the missing font requirement instead of appearing inactive.
- No collaborators available: preview must explain that a collaborator is required.
- Newly added field without a font: it must inherit the selected/default font and never save an empty `fontAssetId`.
- Long values: the editor must visibly identify overflow without silently clipping the text.
- Server preview failure: the status message must expose the actionable error and preserve the draft id.

---

### Task 1: Make prerequisite validation explicit

**Files:**
- Create: `src/modules/signatures/editor-validation.ts`
- Test: `src/modules/signatures/editor-validation.test.ts`
- Modify: `app/(protected)/utilities/signatures/templates/templates-screen.tsx`

**Interfaces:**
- Produce `validateTemplateEditorPrerequisites(input): { ok: true } | { ok: false; message: string }`.
- Validate active company, selected background, at least one font, at least one collaborator, and every scene field having a valid `fontAssetId`.

- [x] Write failing unit tests for missing font assets, missing collaborators, and empty field font ids.
- [x] Run the focused tests and confirm failure.
- [x] Implement the pure validation helper.
- [x] Replace the generic `hasAssets` guard with the helper and show the exact missing requirement in the live status region.
- [x] Run focused tests, typecheck, and ESLint.

### Task 2: Render real collaborator values in the editor

**Files:**
- Create: `src/modules/signatures/editor-preview.ts`
- Test: `src/modules/signatures/editor-preview.test.ts`
- Modify: `app/(protected)/utilities/signatures/templates/scene-editor.tsx`
- Modify: `app/(protected)/utilities/signatures/templates/templates-screen.tsx`

**Interfaces:**
- Produce `buildEditorPreviewValues(collaborator, companyName): Record<FieldKey, string>`.
- Produce `findOverflowingFields(scene, values, measureText): string[]`.

- [x] Write failing tests for all collaborator fields and long text overflow.
- [x] Run focused tests and confirm failure.
- [x] Implement pure value mapping and overflow detection using measured text width.
- [x] Pass a selected/sample collaborator and company name into `SceneEditor`.
- [x] Render field values instead of field labels and show a visible non-color overflow indicator.
- [x] Run focused tests, typecheck, and ESLint.

### Task 3: Load the selected private font and show useful sizing feedback

**Files:**
- Modify: `app/(protected)/utilities/signatures/templates/scene-editor.tsx`
- Modify: `app/(protected)/utilities/signatures/templates/templates-screen.tsx`
- Test: `app/(protected)/utilities/signatures/templates/scene-editor.test.tsx`

- [x] Add a failing component assertion that a selected field renders its collaborator value.
- [x] Add a client-only font loading effect using `FontFace` and the existing authenticated asset route.
- [x] Use the loaded font in preview styles and recalculate overflow after font load.
- [x] Add a clear “font required” state when the selected field has no font.
- [x] Run the component test and lint.

### Task 4: Show the authoritative server preview after saving

**Files:**
- Modify: `app/(protected)/utilities/signatures/templates/templates-screen.tsx`
- Test: `app/(protected)/utilities/signatures/templates/templates-screen.test.tsx`

- [x] Add failing tests for successful save enabling preview and successful preview displaying the returned PNG.
- [x] Add preview image state and render the server result with dimensions and accessible alternative text.
- [x] Preserve `draftId` after preview errors and announce actionable status text.
- [x] Verify preview uses the first available collaborator until a collaborator selector is added.
- [x] Make preview available before an explicit save by persisting the current scene automatically.
- [x] Run component tests and typecheck.

### Task 5: End-to-end verification

- [x] Run `pnpm test`.
- [x] Run `pnpm exec tsx scripts/verify-signature-database.ts`.
- [x] Run `pnpm lint`.
- [x] Run `pnpm typecheck`.
- [x] Run `pnpm build`.
- [x] Perform browser QA for missing-font messaging, collaborator messaging, real text rendering, overflow indication, save, and server preview.
- [x] Run `git diff --check`.

## Verification Evidence

- Focused editor tests: 9 passed.
- Full suite with `pnpm exec vitest run --passWithNoTests --fileParallelism=false --maxWorkers=4`: 1808 passed, 26 skipped.
- `pnpm exec tsx scripts/verify-signature-database.ts`: 13/13 passed.
- `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `git diff --check`: passed.
- Browser QA confirmed the exact missing-font message and disabled preview state when the local organization has no fonts or collaborators.
