# Signature Generator Finalization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the locally safe signature-generator workflow with generation history and manual artifact download, while keeping production font isolation, private Storage, and real email delivery blocked.

**Architecture:** Reuse the existing organization-scoped signature jobs/items and canonical renderer. Add read-only history queries and a manual-download action that validates job ownership, renders only frozen snapshots, and returns a bounded ZIP response. No schema or cloud changes.

**Tech Stack:** Next.js 16, React, TypeScript, Drizzle PostgreSQL, Vitest, existing renderer.

**Spec:** `docs/superpowers/specs/2026-11-30-signature-generator-design.md`

## Global Constraints

- Administrator-only and organization-scoped.
- Published template versions and collaborator data are immutable inputs to a job.
- Manual email/download is the default; automatic email requires explicit acknowledgement.
- No new migrations, cloud changes, live font uploads, or production font rendering until process isolation exists.
- Existing canonical renderer remains authoritative.

## Review Focus

- Cross-organization or cross-company job IDs must be rejected.
- Archived or malformed jobs must not render arbitrary assets.
- Partial render failures must identify affected items without corrupting other artifacts.
- Large downloads must respect the existing batch cap and ZIP memory limits.
- History must preserve snapshot data rather than re-reading mutable collaborator records.

---

### Task 1: Generation history

**Files:**
- Modify: `src/modules/signatures/generation.ts`
- Create: `src/modules/signatures/history.test.ts`
- Create: `app/(protected)/utilities/signatures/history/page.tsx`
- Create: `app/(protected)/utilities/signatures/history/history-screen.tsx`

- [x] Add focused coverage for snapshot-based history summaries.
- [x] Implement `getGenerationHistory(scope)` and `getGenerationDetail(scope, jobId)`.
- [x] Add history screen with status, company, date, counts, and item detail.
- [x] Verify focused tests, typecheck, and ESLint.

### Task 2: Manual artifact download

**Files:**
- Modify: `src/modules/signatures/generation.ts`
- Create: `src/modules/signatures/download.test.ts`
- Create: `app/(protected)/utilities/signatures/history/actions.ts`
- Create: `app/(protected)/utilities/signatures/history/download-route.ts`

- [x] Add focused coverage for frozen render values and safe filenames.
- [x] Implement a server-only PNG download service using the canonical renderer and authorized asset resolver.
- [x] Return an individual PNG response without sending email or writing to cloud Storage.
- [x] Verify typecheck, focused tests, build, and protected browser route.

### Task 3: Navigation, cleanup, and final verification

**Files:**
- Modify: signature-generator navigation and progress documentation.
- Test: existing focused signature tests and disposable PostgreSQL harness.

- [x] Link history from Collaborators, Templates, and Generations.
- [x] Remove only synthetic QA collaborators after browser verification.
- [x] Run PostgreSQL harness, focused suite, typecheck, ESLint, build, and browser QA.
- [x] Document blocked production work and verification evidence.
