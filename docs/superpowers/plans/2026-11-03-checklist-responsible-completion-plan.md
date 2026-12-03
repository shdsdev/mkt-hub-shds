# Checklist Responsible Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Let task assignees manage their own subtasks and completion state while making row actions and completed groups clear and consistent.

**Architecture:** Keep completion derived from the existing task rows and `parentTaskId`; enforce the parent/subtask invariant inside the checklist service transaction. Keep authorization in server actions, with a narrow responsible-user mutation path. The client will open the existing Sheet from the whole row and expose a compact action column without adding a rejected status.

**Tech Stack:** Next.js 16, React, TypeScript, Drizzle, PostgreSQL, Vitest, Testing Library, Tailwind.

## Global Constraints

- Preserve the existing one-level subtask model.
- Preserve read-only access for users who are neither admins/editors nor the assigned responsible user.
- Do not add a rejected/cancelled task state or a new migration unless the existing schema cannot express the behavior.
- Enforce permissions and completion invariants on the server, not only in UI state.
- Preserve existing checkbox animations and accessible focus states.

---

### Task 1: Enforce completion invariants in the checklist service

**Files:**
- Modify: `src/modules/events/checklist-service.ts`
- Test: `src/modules/events/checklist-service.test.ts`

**Interfaces:**
- `updateChecklistTask(input)` continues to update task details but rejects completing a parent with pending subtasks.
- Add a focused service operation for toggling completion if the existing update shape cannot express the invariant cleanly.
- Child completion automatically synchronizes the parent task inside the same transaction.

- [x] **Step 1: Write failing tests** for rejecting a parent completion with pending children, auto-completing a parent after the last child, and reopening a parent when a child is reopened.
- [x] **Step 2: Run the focused service tests and confirm the new cases fail for the missing invariant.**
- [x] **Step 3: Implement the smallest transactional completion logic using `parentTaskId` and existing `completed` fields.**
- [x] **Step 4: Run `pnpm vitest run src/modules/events/checklist-service.test.ts` and confirm all service tests pass.**
- [x] **Step 5: Refactor only if the invariant logic is duplicated, keeping the transaction boundary intact.**

### Task 2: Add responsible-user authorization and actions

**Files:**
- Modify: `app/(protected)/events/[id]/organization/actions.ts`
- Modify: `src/modules/events/checklist-service.ts`
- Modify: `src/modules/events/index.ts`
- Test: `app/(protected)/events/[id]/organization/actions.test.ts`

**Interfaces:**
- Admins and event editors retain full mutation access.
- The assigned responsible user may create a direct subtask under their assigned task and toggle completion for that task or its subtasks.
- The responsible user may not edit title, assignee, due date, notes, reorder, move, or delete.

- [x] **Step 1: Write failing action tests** covering an assigned responsible user, an unassigned user, and an assigned user attempting a forbidden field mutation.
- [x] **Step 2: Run the focused action tests and confirm permission cases fail.**
- [x] **Step 3: Add server-side task lookup and narrow authorization helpers; keep the existing admin/editor `authorize` path for structural edits.**
- [x] **Step 4: Add a completion action that delegates to the transactional service behavior and revalidates the organization route.**
- [x] **Step 5: Update subtask creation authorization so only the task responsible, admin, or editor can create it.**
- [x] **Step 6: Run the focused action tests and confirm all cases pass.**

### Task 3: Make the checklist row interactive and show completion actions

**Files:**
- Modify: `app/(protected)/events/[id]/organization/organization-checklist.tsx`
- Test: `app/(protected)/events/[id]/organization/organization-checklist.test.tsx`

**Interfaces:**
- Clicking any non-interactive part of a task row opens the existing task Sheet.
- Action buttons stop propagation and invoke the server completion action.
- The action column exposes a green completion toggle, not a red rejection action.
- The UI hides or disables completion/subtask controls according to the effective permissions passed by the page.

- [x] **Step 1: Write failing component tests** for row-wide Sheet opening, action click isolation, and completion action labels.
- [x] **Step 2: Run the focused component tests and confirm the new interaction tests fail.**
- [x] **Step 3: Add row click handling with an interactive-element guard and add the action column using accessible icon buttons with visible state text/tooltips.**
- [x] **Step 4: Wire the completion action through the existing form/action pattern and preserve loading/error feedback.**
- [x] **Step 5: Run the focused component tests and confirm they pass.**

### Task 4: Show completed group state

**Files:**
- Modify: `app/(protected)/events/[id]/organization/organization-checklist.tsx`
- Test: `app/(protected)/events/[id]/organization/organization-checklist.test.tsx`

**Interfaces:**
- A group is complete when every top-level task is complete.
- The group header shows a green visual state, check icon, and completed count.
- Reopening any top-level task immediately removes the completed state.
- Empty groups remain neutral rather than green.

- [x] **Step 1: Write failing tests** for complete, incomplete, and empty groups.
- [x] **Step 2: Run the focused component tests and confirm the group-state assertions fail.**
- [x] **Step 3: Derive group completion during render and apply semantic text plus color, preserving contrast and responsive layout.**
- [x] **Step 4: Run the focused component tests and confirm they pass.**

### Task 5: Verify the integrated change

**Files:**
- No additional production files expected.

- [x] **Step 1: Run `pnpm typecheck`.**
- [x] **Step 2: Run the focused organization tests.**
- [x] **Step 3: Run `pnpm build`.**
- [x] **Step 4: Run the full test suite and record any unrelated pre-existing warnings separately.**
- [x] **Step 5: Run the UI detector against the changed organization component.**
- [x] **Step 6: Inspect `git diff` and `git status` to ensure unrelated worktree changes were not modified.**
