# User Theme Toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow `MARKETING_USER`, `EVENT_EDITOR`, and `RECEPTION` users to switch between `light` and `dark` from the profile dropdown while preserving all existing theme choices for `ADMIN`.

**Architecture:** Reuse the persisted `users.theme` preference and the existing `updateUserThemeAction` server action. Pass the current theme from `ProtectedLayout` into the client sidebar, render one opposite-mode action in the existing profile dropdown, and enforce the role allowlist on the server before updating the preference.

**Tech Stack:** Next.js App Router 16, React 19, TypeScript, server actions, Drizzle, Vitest, existing `lucide` icons and dropdown components.

## Global Constraints

- Non-admin roles may persist only `light` or `dark`.
- `ADMIN` may persist any valid registered theme.
- The server action is the authorization boundary; client form values are untrusted.
- Preserve the existing Settings theme picker and admin-only color editor.
- Keep the existing profile card, Settings link, and sign-out behavior unchanged.
- Keep user-facing copy in the project's existing Spanish UI language.

---

### Task 1: Add Role-Based Theme Authorization

**Files:**
- Modify: `app/(protected)/settings/actions.ts:34-44`
- Test: `app/(protected)/settings/actions.test.ts`

**Interfaces:**
- Consumes: `getCurrentUser`, `isAdmin`, `isValidThemeId`, `updateTheme`.
- Produces: `updateUserThemeAction(formData: FormData): Promise<void>` accepting base themes for non-admin roles and all valid themes for `ADMIN`.

- [ ] **Step 1: Write failing authorization tests**

Add tests around `updateUserThemeAction` that mock an authenticated active user and assert:

```ts
it.each(["MARKETING_USER", "EVENT_EDITOR", "RECEPTION"])(
  "%s can select light and dark only",
  async (role) => {
    mocks.getCurrentUser.mockResolvedValue(userWithRole(role));
    await updateUserThemeAction(formDataWithTheme("dark"));
    expect(mocks.updateTheme).toHaveBeenCalledWith("user-1", "dark");

    mocks.updateTheme.mockClear();
    await updateUserThemeAction(formDataWithTheme("midnight"));
    expect(mocks.updateTheme).not.toHaveBeenCalled();
  },
);

it("allows admin to select a special theme", async () => {
  mocks.getCurrentUser.mockResolvedValue(userWithRole("ADMIN"));
  await updateUserThemeAction(formDataWithTheme("midnight"));
  expect(mocks.updateTheme).toHaveBeenCalledWith("user-1", "midnight");
});
```

Use the existing test helpers and mocks in `app/(protected)/settings/actions.test.ts`; do not broaden the action's redirect or rate-limit behavior.

- [ ] **Step 2: Run the focused test and verify it fails**

Run:

```bash
pnpm vitest run "app/(protected)/settings/actions.test.ts"
```

Expected: the non-admin special-theme case currently calls `updateTheme`, demonstrating that the role allowlist is missing.

- [ ] **Step 3: Implement the allowlist**

In `updateUserThemeAction`, keep the existing authentication and rate-limit checks, validate the submitted ID, then reject special themes for non-admin roles before `updateTheme`:

```ts
const allowedForNonAdmin = themeId === "light" || themeId === "dark";
if (!isAdmin(user.profile) && !allowedForNonAdmin) return;
```

This preserves all valid theme IDs for `ADMIN`.

- [ ] **Step 4: Run the focused tests**

Run:

```bash
pnpm vitest run "app/(protected)/settings/actions.test.ts"
```

Expected: all tests in the file pass, including the new role matrix.

- [ ] **Step 5: Commit the authorization unit**

```bash
git add -- "app/(protected)/settings/actions.ts" "app/(protected)/settings/actions.test.ts"
git commit -m "feat(theme): allow base mode selection by user roles"
```

Rollback boundary: revert only this commit to restore the current admin-only theme update policy.

### Task 2: Pass Current Theme Through the Protected Shell

**Files:**
- Modify: `app/(protected)/layout.tsx:20-23`
- Modify: `app/(protected)/sidebar.tsx:91-105`

**Interfaces:**
- Consumes: `user.profile.theme` and the existing `AppSidebar` props.
- Produces: `AppSidebar({ email, role, theme })` where `theme` is `string | null | undefined`.

- [ ] **Step 1: Update the protected layout call site**

Pass the stored preference without resolving it in the layout:

```tsx
<AppSidebar
  email={user.email}
  role={user.profile.role}
  theme={user.profile.theme}
/>
```

- [ ] **Step 2: Extend the sidebar prop contract**

Update the component signature to accept:

```ts
export function AppSidebar({
  email,
  role,
  theme,
}: {
  email: string;
  role: string;
  theme?: string | null;
})
```

Import `THEMES` and `DEFAULT_THEME_ID` from `@/modules/users`, resolve the current registered theme with the default fallback, and derive the target base theme from its mode:

```ts
const currentTheme = THEMES.find((item) => item.id === theme) ??
  THEMES.find((item) => item.id === DEFAULT_THEME_ID)!;
const targetThemeId = currentTheme.mode === "dark" ? "light" : "dark";
```

- [ ] **Step 3: Run typecheck**

Run:

```bash
pnpm typecheck
```

Expected: no TypeScript errors from the new prop or theme lookup.

- [ ] **Step 4: Commit the shell wiring**

```bash
git add -- "app/(protected)/layout.tsx" "app/(protected)/sidebar.tsx"
git commit -m "feat(theme): expose current theme in profile shell"
```

Rollback boundary: revert this commit to remove only the current-theme data flow; no theme persistence behavior changes.

### Task 3: Add the Quick Toggle to the Profile Dropdown

**Files:**
- Modify: `app/(protected)/sidebar.tsx:6-27,204-260`
- Test: `app/(protected)/sidebar.test.tsx`

**Interfaces:**
- Consumes: `targetThemeId` from Task 2 and `updateUserThemeAction` from Task 1.
- Produces: one profile-dropdown form action targeting `light` or `dark`, with accessible Spanish label and mode icon.

- [ ] **Step 1: Add the failing sidebar assertions**

Extend the existing sidebar render tests to assert the menu exposes the correct action for each current mode:

```ts
expect(renderSidebar({ role: "RECEPTION", theme: "light" })).toContain("Cambiar a modo oscuro");
expect(renderSidebar({ role: "EVENT_EDITOR", theme: "dark" })).toContain("Cambiar a modo claro");
expect(renderSidebar({ role: "ADMIN", theme: "midnight" })).toContain("Cambiar a modo claro");
```

Keep the existing assertions for Settings visibility and sign-out intact. Adapt the local test helper to pass the new `theme` prop.

- [ ] **Step 2: Run the focused sidebar test and verify it fails**

Run:

```bash
pnpm vitest run "app/(protected)/sidebar.test.tsx"
```

Expected: the new labels are absent because the dropdown has no theme action yet.

- [ ] **Step 3: Add the server-action form to the dropdown**

Import `Sun`, `Moon`, and `updateUserThemeAction`. Add this item after the profile header separator and before Settings/sign-out:

```tsx
<form action={updateUserThemeAction}>
  <input type="hidden" name="themeId" value={targetThemeId} />
  <DropdownMenuItem
    nativeButton
    render={<button type="submit" className="w-full" />}
  >
    {targetThemeId === "dark" ? <Moon size={16} /> : <Sun size={16} />}
    {targetThemeId === "dark" ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
  </DropdownMenuItem>
</form>
<DropdownMenuSeparator />
```

The form is rendered for all authenticated users, including `ADMIN`. The server action remains responsible for rejecting any forged special-theme submission from non-admin roles.

- [ ] **Step 4: Run focused tests**

Run:

```bash
pnpm vitest run "app/(protected)/sidebar.test.tsx" "app/(protected)/settings/actions.test.ts"
```

Expected: all focused tests pass.

- [ ] **Step 5: Run project verification**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm test
```

Expected: lint and typecheck pass. The full suite must not introduce failures beyond the two known unrelated failures previously observed in `benefit-redemption-form.test.tsx` and `qr/bulk-actions.test.ts`.

- [ ] **Step 6: Commit the user-facing toggle**

```bash
git add -- "app/(protected)/sidebar.tsx" "app/(protected)/sidebar.test.tsx"
git commit -m "feat(theme): add profile menu mode toggle"
```

Rollback boundary: revert this commit to remove only the dropdown control and its UI tests while retaining the server authorization and theme data flow.

## Manual Verification

After all tasks, sign in as each role and open the profile dropdown:

1. `MARKETING_USER`: light changes to dark and dark changes to light.
2. `EVENT_EDITOR`: light changes to dark and dark changes to light.
3. `RECEPTION`: light changes to dark and dark changes to light.
4. `ADMIN`: special dark theme switches to light; Settings still lists and can select all visible themes.
5. Confirm the dropdown still contains Settings where currently permitted and Cerrar sesión for every role.
