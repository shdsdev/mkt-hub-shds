# Event Location Card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the public event location card below the invitation image so it no longer obscures important image content.

**Architecture:** Keep the location data in `EventLandingPage`, but render it as a sibling card immediately after the hero image container and before the agenda/form sections. Preserve the existing image presentation and registration flow.

**Tech Stack:** Next.js, React, Tailwind CSS, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-27-event-location-card-design.md`

## Global Constraints

- Remove the location card from the hero image overlay.
- Render it immediately below the hero image and before the registration form.
- Preserve the current white surface, rounded corners, readable text, and subtle shadow.
- Long addresses must wrap without horizontal overflow.
- If no location exists, render nothing.

## Review Focus

- Location present: card appears outside the image and before registration.
- Location absent: no empty location card is rendered.
- Long address: wraps within the landing width without horizontal overflow.
- Hero image: remains unchanged and keeps its non-cropping behavior.
- Registration flow: remains in the same section and receives the same props.

### Task 1: Relocate the event location card

**Files:**
- Modify: `app/events/[id]/page.tsx`
- Test: `app/events/[id]/page.test.tsx`

**Interfaces:**
- Consumes: `event.location` from `EventLandingPage`.
- Produces: a conditional location card rendered after the hero container.

- [ ] **Step 1: Add the failing regression test**

Extend the published event fixture with a location and assert that the rendered location card is not nested inside the hero image container while remaining present in the landing output.

- [ ] **Step 2: Run the focused test and confirm it fails**

Run:

```bash
pnpm vitest run "app/events/[id]/page.test.tsx"
```

Expected: the new structural assertion fails because the location card is currently rendered inside the hero container.

- [ ] **Step 3: Move the location card**

In `app/events/[id]/page.tsx`, remove the `event.location` overlay from the hero container and render it immediately after that container as a conditional sibling. Use a full-width, wrapping card with the existing white background, rounded corners, readable text, and subtle shadow.

- [ ] **Step 4: Run focused verification**

Run:

```bash
pnpm vitest run "app/events/[id]/page.test.tsx"
pnpm typecheck
pnpm lint
git diff --check
```

Expected: all commands pass with zero failures or errors.

- [ ] **Step 5: Commit the work unit**

```bash
git add app/events/[id]/page.tsx app/events/[id]/page.test.tsx
git commit -m "fix(events): move landing location below hero"
```
