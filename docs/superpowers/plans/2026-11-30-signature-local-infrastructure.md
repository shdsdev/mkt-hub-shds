# Local Signature Infrastructure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable a complete local signature workflow with private assets, isolated rendering, persisted PNG artifacts, and simulated delivery.

**Architecture:** Reuse the existing organization-scoped signature schema and canonical renderer. Add server actions for validated multipart uploads, a child-process renderer protocol, a lease-based local worker, and artifact-backed downloads. Keep real cloud/email configuration out of this phase.

**Tech Stack:** Next.js 16, TypeScript, Drizzle PostgreSQL, Supabase local Storage, Node child processes, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-signature-local-infrastructure-design.md`

## Global Constraints

- Local Supabase only; no production cloud changes.
- Administrator-only and organization-scoped.
- Published templates and generation items remain immutable snapshots.
- The canonical renderer remains authoritative.
- Fonts are accepted only by the isolated worker path.
- Manual delivery remains the default.

## Review Focus

- Cross-organization asset and job IDs must return not-found/forbidden behavior.
- Uploads with valid extensions but invalid bytes must be rejected.
- Worker crashes and timeouts must release leases and record bounded errors.
- Retries must not create duplicate artifact metadata.
- Local automatic delivery must never call a production provider.

---

### Task 1: Local asset upload

**Files:**
- Create: `app/(protected)/utilities/signatures/templates/asset-actions.ts`
- Create: `app/(protected)/utilities/signatures/templates/asset-upload.tsx`
- Modify: `app/(protected)/utilities/signatures/templates/templates-screen.tsx`
- Create: `src/modules/signatures/asset-upload.test.ts`

- [x] Write failing tests for multipart parsing and invalid asset rejection.
- [x] Implement administrator-scoped upload action using `storeAsset`.
- [x] Add upload controls for background PNG/JPEG and font TTF/OTF.
- [x] Refresh editor data after successful upload.
- [x] Run focused tests, typecheck, and ESLint.

### Task 2: Isolated renderer protocol

**Files:**
- Create: `src/modules/signatures/worker-protocol.ts`
- Create: `src/modules/signatures/worker-renderer.ts`
- Create: `src/modules/signatures/worker-renderer.test.ts`

- [x] Write failing tests for bounded payloads and successful PNG response.
- [x] Implement a line-delimited child-process protocol with no secrets.
- [x] Render using the canonical renderer and return structured issues.
- [x] Enforce timeout and payload size limits.
- [x] Run focused tests.

### Task 3: Artifact persistence and worker

**Files:**
- Create: `src/modules/signatures/worker.ts`
- Create: `scripts/signature-worker.ts`
- Modify: `src/modules/signatures/download.ts`
- Create: `src/modules/signatures/worker.test.ts`

- [x] Implement lease-based item processing and artifact metadata persistence.
- [x] Add job aggregation and local worker CLI.
- [x] Make manual download prefer persisted artifacts with render fallback only for local compatibility.
- [x] Run local worker idle verification and focused tests.

### Task 4: Local delivery adapter and end-to-end verification

**Files:**
- Create: `src/modules/signatures/delivery.ts`
- Create: `src/modules/signatures/delivery.test.ts`
- Modify: `package.json`
- Modify: `.env.example`
- Modify: `docs/signature-storage-foundation.md`

- [x] Write failing tests proving local delivery receipts without provider calls.
- [x] Implement the local adapter boundary.
- [x] Add `signatures:worker` script and local configuration.
- [x] Run build, typecheck, focused tests, Storage setup, and browser QA.
