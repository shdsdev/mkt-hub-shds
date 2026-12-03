# Collaborator Row Edit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Separate the collaborator directory's Position and Area columns and open the existing edit modal by activating a collaborator row, removing the per-row Edit button.

**Architecture:** Keep `CollaboratorDialog` and the existing `editing` state unchanged. Make each data row the single edit trigger with mouse and keyboard activation, while preserving table semantics and pagination.

**Tech Stack:** Next.js, React, TypeScript, Vitest, Base UI.

**Spec:** User-approved request in the conversation.

## Global Constraints

- Preserve the existing collaborator modal and organization-scoped save flow.
- Remove the visible per-row Edit button.
- Keep the row accessible from keyboard with `Tab`, `Enter`, and `Space`.
- Preserve filters, pagination, company badges, and inactive-company display.

## Review Focus

- Clicking a row opens the correct collaborator in the existing modal.
- Pressing Enter or Space on a focused row opens the same modal.
- Separate Position and Area cells display their respective values independently.
- Pagination and filtering continue to operate without activating a row accidentally.
- The row remains identifiable to assistive technology without exposing a redundant Edit button.

### Task 1: Make collaborator rows editable

**Files:**
- Modify: `app/(protected)/utilities/signatures/collaborators/collaborators-screen.tsx`
- Test: `app/(protected)/utilities/signatures/collaborators/collaborators-screen.test.tsx`

**Interfaces:**
- Consumes: existing `setEditing(c)` state transition and `CollaboratorDialog`.
- Produces: a row activation handler and separate Position/Area table cells.

- [x] **Step 1: Write failing component assertions**

Add tests that render a collaborator with both catalog values and assert:
- the table has separate `Puesto` and `Área` headers/cells;
- the row has an accessible row-edit label and `tabIndex=0`;
- clicking the row opens the existing modal;
- pressing Enter or Space opens the modal;
- no row-level Edit button is rendered.

- [x] **Step 2: Run the focused test and verify it fails**

Run:
`pnpm exec vitest run 'app/(protected)/utilities/signatures/collaborators/collaborators-screen.test.tsx'`

Expected: FAIL because the current table combines Position/Area and still renders an Edit button.

- [x] **Step 3: Implement row activation**

In `CollaboratorsScreen`, add a shared row activation function that:
- sets the selected collaborator;
- closes import mode;
- handles `Enter` and `Space` while preventing default Space scrolling;
- ignores activation from nested interactive controls if any remain.

Render separate Position and Area `<td>` elements, add `tabIndex={0}`, `role="button"`, and an accessible label to each collaborator row, and remove the Pencil/Edit button.

- [x] **Step 4: Run focused tests**

Run the focused Vitest command again. Expected: all collaborator screen tests pass.

- [x] **Step 5: Run validation**

Run:
- `pnpm typecheck`
- `pnpm exec eslint 'app/(protected)/utilities/signatures/collaborators/collaborators-screen.tsx' 'app/(protected)/utilities/signatures/collaborators/collaborators-screen.test.tsx'`
- `git diff --check`

Expected: all commands exit successfully.
