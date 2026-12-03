# Sidebar Hover Contrast Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make sidebar hover states readable and visually distinct in the `lark-orange` and `carbon` themes.

**Architecture:** Keep the shared sidebar primitive responsible for semantic token usage and remove theme-incorrect hard-coded white hover text from the app sidebar. Tune only the theme-specific sidebar accent tokens so hover surfaces remain local to navigation and active states remain unchanged.

**Tech Stack:** Next.js 16, React 19, Tailwind CSS 4, TypeScript, CSS custom properties.

## Global Constraints

- Preserve active-state accent styling, focus rings, navigation behavior, and existing icon hover animation.
- Scope the change to sidebar navigation styles; do not alter shared link hover behavior across the application.
- Do not modify unrelated existing worktree changes.

---

### Task 1: Fix theme-aware sidebar hover styles

**Files:**
- Modify: `app/(protected)/sidebar.tsx:77-85,287-298`
- Modify: `app/globals.css:273-297`

**Interfaces:**
- Consumes: Existing `--sidebar-accent`, `--sidebar-accent-foreground`, and `SidebarMenuButton` classes.
- Produces: Readable hover text and a visible neutral hover surface for both themes.

- [ ] **Step 1: Remove hard-coded white hover text from app sidebar navigation.**

  Replace `hover:text-white` with `hover:text-sidebar-accent-foreground` in `NavItem` and the QR Short Links trigger. Replace the manually forced white icon wrapper with the same semantic foreground token so the icon follows the theme.

- [ ] **Step 2: Increase the theme-specific hover surface contrast.**

  Set the `carbon` sidebar accent to a lighter charcoal than its current `#343434`, and set `lark-orange` to a medium warm gray rather than the nearly indistinguishable `#f1f0ec`. Keep each theme's accent foreground dark/light respectively. Add narrowly scoped sidebar hover selectors so the existing app-wide `a:hover` and `button:hover` rules cannot override the sidebar's semantic hover foreground; exclude active items from those selectors.

- [ ] **Step 3: Run the targeted static checks.**

  Run `pnpm lint` and `pnpm typecheck`.

  Expected: both commands exit with code 0 and report no new errors.

- [ ] **Step 4: Run the Impeccable mechanical detector on changed UI files.**

  Run `C:\Users\javier.enriquez\.agents\skills\impeccable\scripts\impeccable.cmd detect --json "app/(protected)/sidebar.tsx" "app/globals.css"`.

  Expected: detector completes and reports no blocking contrast or interaction issue introduced by the change.

### Task 2: Verify behavior and worktree scope

**Files:**
- Test: `app/(protected)/sidebar.tsx` through the existing app surface and static checks.

**Interfaces:**
- Consumes: Theme-specific sidebar hover styles from Task 1.
- Produces: Confirmation that `lark-orange` uses dark hover text on gray and `carbon` uses light hover text on lighter charcoal.

- [ ] **Step 1: Inspect the final diff.**

  Run `git diff -- app/(protected)/sidebar.tsx app/globals.css docs/superpowers/specs/2026-10-29-sidebar-hover-contrast-design.md docs/superpowers/plans/2026-10-29-sidebar-hover-contrast.md`.

  Expected: only the approved sidebar hover changes and their design/plan documents are present.

- [ ] **Step 2: Check repository status for unrelated changes.**

  Run `git status --short`.

  Expected: pre-existing `.atl`, `.codex`, `.playwright-cli`, and unrelated documentation changes remain untouched.
