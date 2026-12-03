# Responsive Invitation Art Direction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the centered invitation artwork use a wide desktop frame and a portrait mobile frame while keeping the location card below the image.

**Architecture:** Keep the existing `EventLandingPage` hero markup and conditional location card. Change only the hero container's responsive aspect ratios and the image's breakpoint-specific object-fit/object-position classes.

**Tech Stack:** Next.js, React, Tailwind CSS, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-27-responsive-invitation-art-direction-design.md`

## Global Constraints

- Keep the event location card below the invitation image exactly as it is.
- Use the invitation's centered composition as the focal point at every viewport.
- On desktop, render a wide hero frame.
- On mobile, render a portrait-oriented hero frame and crop only empty horizontal margins.
- Preserve rounded corners, neutral background, and the no-image fallback.
- Prevent horizontal page overflow.

## Review Focus

- Mobile viewport: centered artwork fills a portrait card without cropping vertical content.
- Desktop viewport: artwork remains wide and centered.
- Breakpoint transition: object-fit changes cleanly at the desktop breakpoint.
- Location card: remains outside and below the hero.
- No image: fallback remains visible with the same rounded container.

### Task 1: Add responsive art-direction regression coverage

**Files:**
- Modify: `app/events/[id]/page.test.tsx`

**Interfaces:**
- Consumes: rendered `EventLandingPage` React element tree.
- Produces: assertions for mobile/desktop aspect-ratio, centered positioning, and preserved location placement.

- [ ] **Step 1: Add the failing assertions**

Extend the existing hero test to assert the rendered output contains a mobile portrait aspect ratio, a desktop wide aspect ratio, centered object positioning, and breakpoint-specific object-fit classes.

- [ ] **Step 2: Run the focused test and confirm it fails**

Run:

```bash
pnpm vitest run "app/events/[id]/page.test.tsx"
```

Expected: the new responsive art-direction assertion fails against the current single-size `object-contain` implementation.

### Task 2: Implement responsive invitation presentation

**Files:**
- Modify: `app/events/[id]/page.tsx`

**Interfaces:**
- Consumes: `event.heroImageUrl` and the existing hero/location layout.
- Produces: a mobile portrait hero and desktop wide hero with centered focal content.

- [ ] **Step 1: Update the hero container**

Use a mobile portrait aspect ratio close to `4/5` and a desktop wide aspect ratio close to the source artwork, while retaining the existing rounded clipping and neutral background.

- [ ] **Step 2: Update image fit behavior**

Use centered positioning at all breakpoints, with mobile `object-cover` to remove empty side margins and desktop `object-contain` to preserve the wide composition.

- [ ] **Step 3: Run the focused test**

Run:

```bash
pnpm vitest run "app/events/[id]/page.test.tsx"
```

Expected: all landing tests pass.

### Task 3: Verify and commit

**Files:**
- Modify: `app/events/[id]/page.tsx`
- Modify: `app/events/[id]/page.test.tsx`

- [ ] **Step 1: Run static checks**

```bash
pnpm typecheck
pnpm lint
git diff --check
```

- [ ] **Step 2: Commit the work unit**

```bash
git add app/events/[id]/page.tsx app/events/[id]/page.test.tsx
git commit -m "fix(events): adapt invitation image by viewport"
```
