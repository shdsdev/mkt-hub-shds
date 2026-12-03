# Companion Confirmation Status Implementation Plan

> **For agentic workers:** Implement this plan inline with the existing repository workflow and preserve unrelated worktree changes.

**Goal:** Tell platform users whether an added companion received confirmation and ensure pending registrations send confirmation to the primary and all active companions when approved.

**Architecture:** Extend the companion action result with an explicit email outcome, render that outcome in the existing success dialog, and keep approval email delivery centralized in the review-status action. The approval path already iterates active attendees, so the change preserves one coordinated send per attendee after the titular registration is approved.

**Tech Stack:** Next.js server actions, React 19, TypeScript, Vitest.

## Global Constraints

- Preserve existing registration, approval, capacity, and invitation behavior.
- Do not send confirmation while the titular registration is not approved.
- Use the existing `CompanionAddedDialog` and notification audit flow.
- Do not modify unrelated worktree changes.

### Task 1: Return Companion Email Outcome

**Files:**
- Modify: `app/(protected)/events/[id]/registrations/actions.ts`
- Modify: `app/(protected)/events/[id]/registrations/actions.test.ts`

- [ ] Add failing tests for confirmed and pending companion additions asserting `emailSent`.
- [ ] Update `AddedCompanion` and `addCompanionAction` to return `emailSent: true` only after a successful confirmation send; return `emailSent: false` for pending registrations.
- [ ] Run the targeted action tests and confirm the new assertions fail before implementation and pass afterward.

### Task 2: Improve Success Dialog Copy

**Files:**
- Modify: `app/(protected)/events/companion-added-dialog.tsx`
- Modify: `app/(protected)/events/[id]/registrations/add-companion-row.tsx`
- Test: `app/(protected)/events/[id]/registrations/add-companion-row.test.tsx`

- [ ] Add the returned `emailSent` field to the dialog companion type and render these messages:
  - `Acompañante agregado y confirmación enviada por correo.`
  - `Acompañante agregado. La confirmación se enviará cuando se apruebe al titular.`
- [ ] Preserve the folio and existing dialog controls.
- [ ] Run the component test and the full targeted registration tests.

### Task 3: Verify Approval Delivery

**Files:**
- Verify: `app/(protected)/events/[id]/registrations/actions.ts`
- Verify: `app/(protected)/events/[id]/registrations/actions.test.ts`

- [ ] Confirm the approved review path sends all active attendees, including companions added while pending.
- [ ] Run typecheck, lint, targeted tests, and production build.
