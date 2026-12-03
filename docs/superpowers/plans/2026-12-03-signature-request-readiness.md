# Signature Request Readiness Implementation Plan

> **Execution note:** Implement this plan task-by-task. Keep each change small and run the focused tests after each behavioral slice.

## Goal

Block approval of an external signature request line when its requested products do not have usable published templates and referenced visual assets. Show the exact missing configuration in Spanish, independently per company line, while preserving existing generation validation.

## Existing Flow

- `getExternalRequestInbox` in `src/modules/signatures/external-requests.ts` returns one row per request line.
- `RequestInbox` groups rows by `requestId` but renders actions per `lineId`.
- `decideExternalRequestLine` changes line status and currently has no readiness guard.
- `previewGeneration` validates that each requested product has a published template.
- A template scene references `backgroundAssetId`; text fields reference `fontAssetId`.

## Tasks

### 1. Add a reusable server-side readiness resolver

**Files:**

- `src/modules/signatures/external-requests.ts`
- `src/modules/signatures/templates.ts` or a nearby signatures domain module if that keeps responsibilities clearer

**Changes:**

- Define and export a line-readiness type containing `ready` and a typed list of missing prerequisites.
- Resolve readiness using only the line's organization and company:
  - For every requested product, locate a published template version.
  - If missing, report `signature_template` and/or `profile_template`.
  - For every selected published version, validate the scene's `backgroundAssetId` exists in `signatureAssets` for the same organization and has kind `background`.
  - Validate every scene field's `fontAssetId` exists in `signatureAssets` for the same organization and has kind `font`.
  - Treat malformed or unavailable referenced assets as missing configuration.
- Keep the query organization-scoped and avoid exposing records from another tenant.
- Return stable, deduplicated missing reasons suitable for UI messages.

### 2. Include readiness in inbox rows

**Files:**

- `src/modules/signatures/external-requests.ts`

**Changes:**

- Extend `ExternalRequestInboxRow` with the server-owned readiness result.
- Compute readiness for each inbox line in `getExternalRequestInbox`, preferably with batched queries or a shared resolver to avoid an N+1 query pattern.
- Preserve the existing grouping and per-line status/action data.

### 3. Revalidate approval on the server

**Files:**

- `src/modules/signatures/external-requests.ts`
- `app/(protected)/utilities/signatures/requests/actions.ts` only if the action contract needs adjustment

**Changes:**

- In `decideExternalRequestLine`, when action is `approve`, reload the target pending/correction line under the current organization and recompute readiness.
- Reject approval with a Spanish message listing every missing prerequisite if readiness is false.
- Leave reject and correction actions available.
- Keep the existing state transition and authorization checks intact.
- Ensure a stale browser cannot approve a line after its templates/assets were removed.

### 4. Block approval and explain the reason in the inbox UI

**Files:**

- `app/(protected)/utilities/signatures/requests/request-inbox.tsx`

**Changes:**

- Add Spanish labels for each readiness reason:
  - `Falta publicar la plantilla de Firma.`
  - `Falta publicar la plantilla de Perfil.`
  - `Falta configurar el fondo de la plantilla.`
  - `Falta configurar la fuente de la plantilla.`
- Render a visible warning beneath each blocked company line, including all applicable reasons.
- Disable both approval buttons for that line: the inline action and the detail dialog action.
- Keep correction and rejection actions independently available.
- Preserve existing checkbox/dropdown/transition patterns and ensure disabled state, focus behavior, and responsive layout remain accessible.
- If the server rejects a stale approval, display the returned Spanish error and do not optimistically change the row status.

### 5. Add regression tests first and update affected tests

**Files:**

- `src/modules/signatures/external-requests.test.ts` or the repository's existing external-request test location
- `app/(protected)/utilities/signatures/requests/request-inbox.test.tsx`

**Coverage:**

- Ready line with both requested published templates and all background/font assets.
- Missing published Signature template blocks approval and reports the correct reason.
- Missing published Profile template blocks approval and reports the correct reason.
- Missing background asset blocks approval.
- Missing font asset blocks approval.
- Server-side approval recheck rejects a stale/incomplete line.
- Two lines in one request can have different readiness states.
- UI disables only the blocked line's approval actions and keeps correction/rejection available.
- Existing generation validation continues to reject incomplete configuration.

Use the project’s current test factories/mocks and keep database assertions organization-scoped.

### 6. Verify the complete change

Run:

```bash
npm run typecheck
npm run lint
npm test -- --runInBand app/(protected)/utilities/signatures/requests/request-inbox.test.tsx src/modules/signatures
npm run build
```

If the repository uses a different exact script for focused tests, use the existing package scripts without changing unrelated configuration.

After edits, run `graphify update .` so `graphify-out/` reflects the new relationships.

## Completion Criteria

- An incomplete company line cannot be approved from the UI or by directly invoking the server action.
- The user sees exactly why approval is blocked in Spanish.
- Lines from the same grouped request remain independently actionable.
- Generation’s existing validation remains intact.
- TypeScript, lint, focused tests, build, and graph update pass.
