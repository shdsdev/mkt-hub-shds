# External Request Sections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Separate active external requests from generated/archived requests in the request inbox.

**Architecture:** Keep the existing `ExternalRequestInboxRow[]` data flow and realtime updates. Group rows in `RequestInbox` by `lineStatus`, rendering actionable/in-progress rows first and only `generated` rows in a compact archive section below.

**Tech Stack:** React, Next.js, TypeScript, Tailwind CSS, Vitest.

**Spec:** Approved in conversation.

## Global Constraints

- Generated/archive section includes only rows with `lineStatus === "generated"`.
- Active section retains all non-generated statuses and their existing actions.
- Preserve Spanish UI, realtime updates, detail modal, and generation status feedback.
- Do not add a backend query or migration for this presentation-only change.

## Review Focus

- Empty active section with archived rows still renders the archive.
- Empty archive section does not render an unnecessary empty archive panel.
- A realtime transition from `generating` to `generated` moves the row between sections.
- Generated rows do not expose approve/reject/correction actions.

### Task 1: Group and render request sections

**Files:**
- Modify: `app/(protected)/utilities/signatures/requests/request-inbox.tsx`
- Test: `app/(protected)/utilities/signatures/requests/request-inbox.test.tsx`

- [ ] Write tests for active/archive grouping, empty states, and generated-row actions.
- [ ] Implement derived active and generated row collections.
- [ ] Render section headings, counts, and compact archive cards while preserving detail access.
- [ ] Run focused inbox tests.
- [ ] Run typecheck and ESLint.
