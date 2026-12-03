# Signature Asset Gallery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Detect uploaded asset types automatically and use image dimensions through a selectable background gallery.

**Architecture:** Keep detection and validation inside the signatures module. Return a stored asset descriptor from the upload action and share one guarded editor operation for uploads and gallery selections. Reuse authorized background metadata reads and canvas-bound validation.

**Tech Stack:** Next.js 16.3.4, React, TypeScript, Sharp, Vitest, existing UI components.

**Spec:** `docs/superpowers/specs/2026-12-02-signature-asset-gallery-design.md`

## Global Constraints

- Support PNG/JPEG backgrounds and TTF/OTF fonts; detect from content, not extensions.
- Retain existing file limits and organization-scoped private access.
- Preserve every text field's coordinates, dimensions, font size, and content.
- Do not automatically resize a scene when mounting the editor or reopening a saved template.
- Preserve existing presets, manual dimensions, immutable publications, and Spanish UI copy.
- No database migration, new dependencies, unrelated concurrency fixes, or commits without user instruction.

## Review Focus

- Missing or incorrect browser MIME: valid supported binary content still detects correctly.
- Rapid background selection: only the most recent explicit selection can update the scene.
- Smaller background: reject the whole scene change, retaining both current background and dimensions.
- Successful upload followed by application failure: retain the asset and distinguish upload success from selection failure.
- Existing custom scenes: inventory refresh and initial metadata reads must not reset saved dimensions or unsaved field edits.

---

### Task 1: Detect and validate asset content — completed

**Files:** Modify `src/modules/signatures/asset-upload.ts`, `src/modules/signatures/asset-upload.test.ts`, `app/(protected)/utilities/signatures/templates/asset-actions.ts`; add `asset-actions.test.ts` beside that action.

**Interfaces:**
- Keep `parseAssetUploadForm(formData: FormData): Promise<AssetUpload>`; infer kind and canonical MIME from bytes rather than requiring `kind`.
- Export a serializable `UploadedSignatureAsset` type from the module with `id`, `kind`, `filename`, `mime`, and optional `dimensions: { width: number; height: number }`.
- Upload action returns `{ ok: true; asset: UploadedSignatureAsset } | { ok: false; error: string }`.

- [x] Write parser tests for PNG/JPEG/TTF/OTF without kind, empty/generic/incorrect MIME, disguised invalid content, unsupported signatures, and oversized files rejected before reading bytes.
- [x] Run `pnpm exec vitest run src/modules/signatures/asset-upload.test.ts`; verify new cases fail before implementation.
- [x] Implement bounded binary-signature detection and delegate structural validation to `validateAssetUpload`; continue rejecting explicit unsupported kinds if a legacy caller sends one.
- [x] Add action tests proving authorization precedes storage and the returned descriptor includes verified image dimensions, but no dimensions for fonts.
- [x] Extend the action return type and run parser/action tests until all pass.

### Task 2: Responsive asset gallery and upload controls — completed

**Files:** Modify `app/(protected)/utilities/signatures/templates/asset-upload.tsx` and `asset-list.tsx`; add component tests beside both.

**Interfaces:**
- `AssetUpload` accepts optional `onUploaded(asset: UploadedSignatureAsset): void | Promise<void>`.
- `AssetList` accepts `selectedBackgroundId?: string`, `onSelectBackground?: (assetId: string) => void`, and `selectionPending?: boolean`.
- Preserve existing asset descriptors and obtain dimensions through `getBackgroundSizeAction(assetId)` rather than exposing storage internals.

- [x] Write failing UI tests asserting no type dropdown, a single file chooser, unchanged supported-file hints, and the descriptor delivered to the editor after upload.
- [x] Write failing gallery tests for contained thumbnails, filenames, dimensions, selected state, keyboard-operable selection, font cards, empty groups, failed image loads, and independent deletion.
- [x] Run the new tests and confirm failures name missing behavior.
- [x] Remove the dropdown; show responsive image cards using authenticated URLs, uncropped thumbnails, lazy loading, visible image-error fallback, and compact font cards.
- [x] Retain deletion confirmation and server errors without selecting the card; show loading and unavailable metadata states.
- [x] Run the component tests until all pass.

### Task 3: Apply selected background dimensions safely — completed

**Files:** Modify `app/(protected)/utilities/signatures/templates/templates-screen.tsx`, `templates-screen.test.tsx`, and `template-size-controls.tsx` if needed to explicitly display automatically adopted dimensions in custom mode.

**Interfaces:**
- Add one editor operation `selectBackground(assetId: string): Promise<void>` shared by upload completion, gallery selection, and the existing background picker.
- Consume `getBackgroundSizeAction` and `resizeTemplateCanvas`; commit background and canvas dimensions together only after validation.

- [x] Write failing tests for image-upload application, gallery selection, unchanged text fields, out-of-bounds rejection, font upload isolation, metadata failures, reversed async responses, and no automatic resize on saved-scene load.
- [x] Test that upload success plus application failure retains the new card with actionable feedback, and that refresh does not discard unsaved editor changes.
- [x] Run `pnpm exec vitest run 'app/(protected)/utilities/signatures/templates/templates-screen.test.tsx'`; verify the new behavior fails.
- [x] Implement explicit-selection sequencing and use the current scene when metadata resolves; ignore outdated results after another selection or template/company/product switch.
- [x] Merge newly uploaded descriptors into the visible asset inventory immediately; refresh server inventory without resetting editor state.
- [x] Show adopted dimensions as custom without changing fields; preserve manual controls and preset behavior.
- [x] Run targeted signature/editor tests until all pass.

### Task 4: Verify and hand off

- [x] Read installed Next.js server-action guidance and relevant modern web guidance before implementing UI/API changes.
- [x] Run `pnpm typecheck` and ESLint on touched source/test files; require zero errors.
- [x] Run `pnpm test -- --fileParallelism=false --maxWorkers=4` and `pnpm build`; report failures without hiding skipped database tests.
- [x] Run `pnpm exec tsx scripts/verify-signature-database.ts`; separately report any existing concurrent-publication failure rather than changing unrelated persistence.
- [ ] Check desktop/mobile layout, focus, loading, error, and thumbnail states if authenticated browser access is available; otherwise explicitly report the login blocker.
- [x] Run `graphify update .`, review only task-owned changes, and summarize outcomes and remaining limitations.

## Execution notes

- Implemented directly in the existing `dev` checkout, preserving unrelated and untracked work; no commits or database changes.
- Background cards live in `background-asset-card.tsx`; selection sequencing lives in `use-background-selection.ts` to keep their responsibilities separate.
- An upload that is already committed remains successful even if its subsequent dimension read is unavailable. Selection can retry the authorized metadata read and explains any application failure.
- Targeted tests: 42 passed. Full suite: 1903 passed, 29 skipped.
- Typecheck, targeted ESLint, production build, and Impeccable mechanical detector passed.
- Disposable PostgreSQL: 15 passed, 1 existing failure in `templates.integration.test.ts > allows only one concurrent publication to win`; no publication persistence changes were made.
- Browser attempt on the actual templates route redirected to `http://localhost:3000/login`. Authenticated desktop/mobile visual verification remains blocked; browser session was closed.
