# Raffle Presence Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Let each raffle choose whether draws require check-in while validating winner presence at draw time and excluding absent attendees from future draws.

**Architecture:** Store the policy on `raffles` as `require_check_in_for_draw`, defaulting to `true`. Eligibility queries use that snapshot of raffle configuration: when enabled they require `checked_in_at`; when disabled they use active, non-cancelled registrations without requiring check-in. Existing absence handling remains authoritative through `raffle_draws.reason = "absence"` and `selectEligibleWinners`.

**Tech Stack:** Next.js App Router, React server actions, TypeScript, Drizzle ORM/Postgres, Vitest.

**Spec:** Approved conversation design: “Exigir check-in” and “Validar presencia al sortear”.

## Global Constraints

- Preserve historical draw snapshots and existing raffle behavior by default.
- Do not create fictitious check-ins.
- An absent winner remains excluded from future draws in the event.
- Keep email behavior event-level and snapshotted on each draw.
- Use TDD for behavior changes.

## Review Focus

- Existing raffles must keep requiring check-in after migration.
- Disabled check-in requirement must include active registered attendees without changing registration status.
- Absence invalidation must exclude the attendee from all later draws.
- Changing the policy must affect future draws only and be audited.
- The UI must expose the setting near the other raffle-level settings with explicit state text.

### Task 1: Persist the raffle policy

**Files:**
- Modify: `src/modules/raffles/db.ts`
- Test: `src/modules/raffles/db.test.ts`
- Create: `drizzle/<generated-presence-mode-migration>.sql`

- [ ] Add `raffles.requireCheckInForDraw` as a non-null boolean defaulting to `true`.
- [ ] Add schema assertions for nullability and default.
- [ ] Generate a Drizzle migration and verify it adds the column without changing existing rows.

### Task 2: Make eligibility honor the policy

**Files:**
- Modify: `src/modules/raffles/service.ts`
- Test: `src/modules/raffles/service.test.ts`

- [ ] Add failing tests for check-in-required and check-in-optional eligibility.
- [ ] Pass the raffle policy into `listEligibleAttendeesWithClient`.
- [ ] Preserve active/non-cancelled/non-waitlisted filtering and existing absence exclusion.
- [ ] Verify draw snapshots and eligible counts remain correct.

### Task 3: Add the event-level server action

**Files:**
- Modify: `app/(protected)/events/[id]/raffle/actions.ts`
- Modify: `src/modules/raffles/index.ts`
- Test: `app/(protected)/events/[id]/raffle/actions.test.ts`
- Test: `src/modules/raffles/service.test.ts`

- [ ] Add a failing action test for toggling the policy.
- [ ] Implement `updateRaffleCheckInRequirement`.
- [ ] Audit the change and revalidate the raffle route.

### Task 4: Expose the setting in the raffle UI

**Files:**
- Modify: `app/(protected)/events/[id]/raffle/raffle-management.tsx`

- [ ] Add a visible “Presencia para el sorteo” control next to email and draw-mode settings.
- [ ] Show “Exigir check-in” or “Validar presencia al sortear”.
- [ ] Keep native form submission, visible status text, loading state, and accessible pressed state.

### Task 5: Verify

- [ ] Run targeted raffle tests.
- [ ] Run `pnpm typecheck`.
- [ ] Run `pnpm lint`.
- [ ] Run `pnpm test`.
- [ ] Run `pnpm build`.
