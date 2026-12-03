# Custom Tag Colors and Input Focus Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add custom HEX colors to event registration tags and keep category inputs focused while editing.

**Architecture:** Extend the shared registration configuration schema to accept named palette values or validated six-digit HEX colors. Keep named-color presentation classes and add inline styles for custom colors. Give editor rows stable keys independent of editable values.

**Tech Stack:** Next.js, React, Zod, Tailwind CSS, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-27-custom-tag-colors-and-input-focus-design.md`

## Global Constraints

- Keep existing named colors compatible with stored event configurations.
- Add six-digit HEX values such as `#8B5CF6`.
- Store normalized custom colors in `registrationFormConfig.occupations[].color`.
- Do not use editable category values or labels as React keys.
- Preserve readable foreground text for custom colors.

## Review Focus

- Existing named colors: schema and visual presentation remain unchanged.
- Valid HEX color: accepted, saved, and rendered with custom styling.
- Invalid HEX color: rejected by schema and not submitted as valid configuration.
- Identifier editing: multiple characters can be typed without losing focus.
- Disabled category: identifier editing behavior remains unchanged.

### Task 1: Extend color validation and presentation

**Files:**
- Modify: `src/modules/events/registration-form-config.ts`
- Modify: `src/lib/events/occupation-presentation.ts`
- Test: `src/modules/events/registration-form-config.test.ts`
- Test: `src/lib/events/occupation-presentation.test.ts`

**Interfaces:**
- Consumes: existing `RegistrationOccupation` configuration values.
- Produces: named or HEX color validation and presentation styles for custom colors.

- [ ] **Step 1: Add failing schema and presentation tests**

Cover valid `#RRGGBB` values, malformed values, and custom presentation styles with readable text contrast.

- [ ] **Step 2: Run focused tests and confirm failures**

```bash
pnpm vitest run "src/modules/events/registration-form-config.test.ts" "src/lib/events/occupation-presentation.test.ts"
```

- [ ] **Step 3: Implement HEX schema and presentation**

Use a six-digit case-insensitive HEX validator. Preserve named color classes and return inline style data for custom values, selecting black or white foreground text based on luminance.

- [ ] **Step 4: Run focused tests**

Expected: all schema and presentation tests pass.

### Task 2: Fix editor focus and add color picker

**Files:**
- Modify: `app/(protected)/events/event-registration-fields.tsx`
- Test: `app/(protected)/events/event-registration-fields.test.tsx`

**Interfaces:**
- Consumes: `RegistrationFormConfig.occupations`.
- Produces: stable keyed rows, native color picker, HEX input, and continuous identifier editing.

- [ ] **Step 1: Add failing editor tests**

Assert that each row exposes a color input and HEX input, and that editing an identifier through multiple input events preserves the latest value without remounting the row.

- [ ] **Step 2: Run the editor test and confirm failures**

```bash
pnpm vitest run "app/(protected)/events/event-registration-fields.test.tsx"
```

- [ ] **Step 3: Implement stable row identity**

Replace the row key based on `occupation.value` with a stable key derived from the row's original identity or a deterministic editor-only identity that does not change when the value changes.

- [ ] **Step 4: Implement the color controls**

Render a native `input type="color"` synchronized with a six-digit HEX text input. Update the occupation color from either control and retain named palette values for existing rows.

- [ ] **Step 5: Run focused editor tests**

Expected: all editor tests pass.

### Task 3: Verify and commit

**Files:**
- Modify: `src/modules/events/registration-form-config.ts`
- Modify: `src/lib/events/occupation-presentation.ts`
- Modify: `app/(protected)/events/event-registration-fields.tsx`
- Modify: corresponding tests

- [ ] **Step 1: Run complete verification**

```bash
pnpm typecheck
pnpm lint
git diff --check
```

- [ ] **Step 2: Commit the work unit**

```bash
git add src/modules/events/registration-form-config.ts src/lib/events/occupation-presentation.ts app/(protected)/events/event-registration-fields.tsx src/modules/events/registration-form-config.test.ts src/lib/events/occupation-presentation.test.ts app/(protected)/events/event-registration-fields.test.tsx
git commit -m "feat(events): support custom tag colors"
```
