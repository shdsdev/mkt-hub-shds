# Responsive Event Landing Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Adapt the public event landing to narrow screens and prevent uploaded invitation images from being cropped.

**Architecture:** Keep the current landing structure and visual identity. Change only the public landing header composition at mobile breakpoints and the hero image sizing behavior in `app/events/[id]/page.tsx`.

**Tech Stack:** Next.js, React, Tailwind CSS, Vitest.

## Global Constraints

- Preserve the current landing content, colors, typography, floating location card, and registration flow.
- On mobile, the event date, event name, and registration CTA must remain readable without horizontal clipping.
- The hero image must show its complete composition; do not use `object-cover` for the uploaded invitation.
- Preserve rounded corners and responsive desktop presentation.

## Review Focus

- Long event names: wrap or resize without forcing horizontal overflow.
- Long date ranges: remain readable without overlapping the CTA.
- Wide invitation images: show the complete image instead of cropping the right side.
- Portrait or unusually tall invitation images: remain contained without breaking the page layout.
- Missing hero image: preserve the existing fallback visual.

### Task 1: Responsive public event landing

**Files:**
- Modify: `app/events/[id]/page.tsx`
- Test: `app/events/[id]/page.test.tsx` if an existing landing test covers rendered classes; otherwise verify with the existing typecheck and a browser viewport check.

**Interfaces:**
- Consumes: `event.name`, `event.heroImageUrl`, `event.location`, and `event.description`.
- Produces: a mobile-safe header and a non-cropping hero image.

- [ ] **Step 1: Add or update the landing regression test**

Pin that the hero image no longer includes `object-cover`, retains rounded corners, and the header uses responsive wrapping/layout classes.

- [ ] **Step 2: Run the focused test and confirm the current implementation fails**

Run:

```bash
pnpm vitest run "app/events/[id]/page.test.tsx"
```

Expected: the regression assertion fails because the current hero uses `object-cover` and the header is a single horizontal row.

- [ ] **Step 3: Update the mobile header**

In `app/events/[id]/page.tsx`, allow the header to wrap on narrow screens and use a compact two-row composition: date and registration CTA remain primary, while the event name can occupy the available width without clipping. Keep the existing desktop inline layout through responsive classes.

- [ ] **Step 4: Update hero image presentation**

Replace the fixed-height `object-cover` behavior with a contained presentation that preserves the image's intrinsic composition, using a neutral background and the existing rounded clipping. Keep a bounded desktop height only where it does not crop the image.

- [ ] **Step 5: Run focused tests and static verification**

Run:

```bash
pnpm vitest run "app/events/[id]/page.test.tsx"
pnpm typecheck
pnpm lint
```

Expected: all commands pass.

- [ ] **Step 6: Validate visually at mobile and desktop widths**

Check the public event landing at a narrow mobile viewport and a desktop viewport. Confirm no horizontal overflow, the full invitation is visible, and the fallback remains unchanged when no image exists.

- [ ] **Step 7: Commit the work unit**

```bash
git add app/events/[id]/page.tsx app/events/[id]/page.test.tsx
git commit -m "fix(events): improve landing responsive layout"
```
