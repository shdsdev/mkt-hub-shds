# Signature Template Editing and Text Color Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a per-field text-color control and allow replacing an existing published template payload in place without creating a new version.

**Architecture:** Keep the existing template editor and Drizzle transaction boundaries. Add a focused color control to the selected-field panel. Add a narrow published-update service that validates organization, status and active generation items, then updates the same template-version row inside a transaction that enables a database trigger override. Expose it through one server action and a published-edit mode in the screen.

**Tech Stack:** TypeScript, Next.js server actions, React, Drizzle PostgreSQL, Vitest, jsdom.

**Spec:** `docs/superpowers/specs/2026-12-04-signature-template-editing-and-text-color-design.md`

## Global Constraints

- Published updates keep the same template-version ID and version number.
- The previous published payload is intentionally lost.
- Generated PNG artifacts and completed job items must not be deleted or modified.
- Published deletion remains physically blocked.
- Active generation items (`pending` or `processing`) referencing the version block the update.
- All operations are organization-scoped and require a signature administrator.
- User-facing errors and success copy are Spanish.
- No new table columns.

## Review Focus

- Updating while a generation item is `pending` or `processing` must be rejected with a Spanish message.
- A version from another organization or with status other than `published` must be rejected.
- An invalid or empty text color must not corrupt the scene.
- Updating must not insert a second published row or change the version number.
- Completed artifacts must remain downloadable after the update.

---

### Task 1: Add the per-field text color control

**Files:**
- Create: `app/(protected)/utilities/signatures/templates/field-color-picker.tsx`
- Modify: `app/(protected)/utilities/signatures/templates/templates-screen.tsx`
- Test: `app/(protected)/utilities/signatures/templates/templates-screen.test.tsx`

**Interfaces:**
- Produces: `FieldColorPicker({ value, onChange, disabled }: { value: string; onChange: (color: string) => void; disabled?: boolean })`
- Consumes: existing `updateField(patch)` in `templates-screen.tsx`.

- [ ] **Step 1: Write the failing screen test**

Add a test that renders a template with a field, changes the color input, and asserts both the canvas style and the saved draft scene:

```tsx
it("updates the selected field text color and persists it in the draft", async () => {
  // render with a valid background/font and one fullName field
  const color = host!.querySelector<HTMLInputElement>('[aria-label="Color del texto"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(color, "#E65313");
    color.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const field = host!.querySelector<HTMLElement>('[aria-label^="Campo de Nombre completo"]')!;
  expect(field.style.color).toBe("rgb(230, 83, 19)");
  await act(async () => [...host!.querySelectorAll("button")].find(button => button.textContent === "Guardar borrador")!.click());
  expect(saveTemplateDraftAction).toHaveBeenCalledWith(expect.objectContaining({
    scene: expect.objectContaining({ fields: [expect.objectContaining({ color: "#E65313" })] }),
  }));
});
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run:

```bash
pnpm exec vitest run "app/(protected)/utilities/signatures/templates/templates-screen.test.tsx"
```

Expected: FAIL because no control with `aria-label="Color del texto"` exists.

- [ ] **Step 3: Implement `FieldColorPicker` and wire it into the selected-field panel**

The component renders a labeled native color input and a visible uppercase HEX value. It must:

- use a stable `useId()` for the label;
- call `onChange(event.target.value.toUpperCase())`;
- disable the input while the editor is pending;
- keep the control reachable by keyboard.

In `templates-screen.tsx`, render it below the `Fuente` select:

```tsx
<FieldColorPicker
  value={field.color}
  onChange={color => updateField({ color })}
  disabled={pending}
/>
```

- [ ] **Step 4: Run the focused test and verify it passes**

Run the same command as Step 2.

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/(protected)/utilities/signatures/templates/field-color-picker.tsx" "app/(protected)/utilities/signatures/templates/templates-screen.tsx" "app/(protected)/utilities/signatures/templates/templates-screen.test.tsx"
git commit -m "feat: add signature field text color"
```

### Task 2: Add the published-update service and database override

**Files:**
- Modify: `src/modules/signatures/templates.ts`
- Modify: `src/modules/signatures/index.ts`
- Modify: `drizzle/meta/_journal.json`
- Create: `drizzle/0097_published_template_override.sql`
- Test: `src/modules/signatures/templates.integration.test.ts`

**Interfaces:**
- Produces: `updatePublishedTemplate(scope: AdminScope, versionId: string, input: TemplateDraftInput): Promise<PublishedTemplateVersion>`
- Produces: index export of the same function.
- Consumes: `validateTemplateDraft`, `templateFor`, `buildNamedTemplateDefinition`, `hashTemplateScene`.

- [ ] **Step 1: Write the failing integration test**

Add tests that:

```ts
const draft = await saveTemplateDraft(scope, input);
const published = await publishTemplate(scope, draft.id);
const updated = await updatePublishedTemplate(scope, published.id, {
  ...input,
  name: "Firma actualizada",
  scene: { ...input.scene, width: 500, height: 120 },
});
expect(updated.id).toBe(published.id);
expect(updated.version).toBe(published.version);
expect(updated.name).toBe("Firma actualizada");
const data = await getTemplateEditorData(scope);
expect(data.templates?.filter(item => item.status === "published")).toHaveLength(1);
expect(data.templates?.find(item => item.id === published.id)?.scene).toMatchObject({ width: 500, height: 120 });
```

Also cover:

- inserting a `signature_job_items` row for the published version with `generationStatus = "pending"` makes the update reject with `No se puede actualizar la publicación mientras hay archivos generándose con esta versión.`;
- updating from another organization rejects with `La publicación no está disponible.`;
- calling update with a draft version rejects because only published versions can be updated.

- [ ] **Step 2: Run the focused integration test**

Run:

```bash
pnpm exec vitest run src/modules/signatures/templates.integration.test.ts
```

Expected: FAIL because `updatePublishedTemplate` is not exported. The suite is skipped when `SIGNATURES_TEST_DATABASE_URL` is absent; record that in the task result.

- [ ] **Step 3: Create migration `0097_published_template_override.sql`**

Replace `public.signature_protect_published_version()` so payload changes are allowed only inside the explicit override transaction. Delete stays blocked and a published row can never become a draft:

```sql
CREATE OR REPLACE FUNCTION public.signature_protect_published_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF OLD.status IN ('published', 'archived') THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Published signature versions cannot be deleted' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'draft' THEN
      RAISE EXCEPTION 'Published signature payloads cannot become drafts' USING ERRCODE = '23514';
    END IF;
    IF (to_jsonb(NEW) - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'status')
      AND current_setting('app.signature_template_override', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'Published signature payloads are immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
```

Append journal entry `idx: 97`, tag `0097_published_template_override`.

- [ ] **Step 4: Implement `updatePublishedTemplate`**

Inside one transaction:

1. call `templateFor(tx, scope, versionId)`;
2. require `status === "published"`;
3. require the loaded template company and product to match `input.companyId` and `input.type`;
4. query `signatureJobItems` for the same organization and `templateVersionId` with `generationStatus` in `["pending", "processing"]`; if any row exists, throw `No se puede actualizar la publicación mientras hay archivos generándose con esta versión.`;
5. run `select set_config('app.signature_template_override', 'on', true)`;
6. update `signatureTemplates.name` and `updatedAt`;
7. update the same `signatureTemplateVersions` row with scene definition, background asset ID, width, height, SHA-256 and `publishedAt: new Date()`;
8. return the `PublishedTemplateVersion` shape using the same `id` and `version`.

- [ ] **Step 5: Run the focused integration test**

Run the same command as Step 2. With a disposable database, expect PASS. Without one, report the suite as skipped.

- [ ] **Step 6: Commit**

```bash
git add src/modules/signatures/templates.ts src/modules/signatures/index.ts src/modules/signatures/templates.integration.test.ts drizzle/meta/_journal.json drizzle/0097_published_template_override.sql
git commit -m "feat: update published signature templates in place"
```

### Task 3: Expose published editing in the screen

**Files:**
- Modify: `app/(protected)/utilities/signatures/templates/actions.ts`
- Modify: `app/(protected)/utilities/signatures/templates/templates-screen.tsx`
- Test: `app/(protected)/utilities/signatures/templates/templates-screen.test.tsx`

**Interfaces:**
- Consumes: `updatePublishedTemplate(scope, versionId, input)` from Task 2.
- Produces: `updatePublishedTemplateAction(versionId: string, input: TemplateDraftInput): Promise<Result<Awaited<ReturnType<typeof updatePublishedTemplate>>>>`

- [ ] **Step 1: Write the failing UI tests**

Cover:

```tsx
it("enters published edit mode and updates the same publication", async () => {
  // published template is rendered
  await act(async () => [...host!.querySelectorAll("button")].find(button => button.textContent === "Editar")!.click());
  expect([...host!.querySelectorAll("button")].some(button => button.textContent === "Actualizar publicación")).toBe(true);
  expect([...host!.querySelectorAll("button")].some(button => button.textContent === "Guardar borrador")).toBe(false);
  // change the name, click Actualizar publicación
  expect(updatePublishedTemplateAction).toHaveBeenCalledWith("published-id", expect.objectContaining({ name: "Nuevo nombre" }));
});

it("cancels published editing and restores the saved scene", async () => {
  // enter edit, change color, click Cancelar edición
  expect(canvasField.style.color).toBe("rgb(255, 255, 255)");
});
```

- [ ] **Step 2: Run the focused screen tests and verify they fail**

Run:

```bash
pnpm exec vitest run "app/(protected)/utilities/signatures/templates/templates-screen.test.tsx"
```

Expected: FAIL because there is no `Editar` or `Actualizar publicación` action.

- [ ] **Step 3: Implement the server action**

Validate the UUID, scene, and background dimensions the same way `saveTemplateDraftAction` does, then call `updatePublishedTemplate`. Revalidate `/utilities/signatures/templates`.

- [ ] **Step 4: Implement published-edit mode**

- Add an `Editar` button only for published list entries.
- On click, store a snapshot of the published name and scene, select it, and set `editingPublishedId`.
- While editing a publication:
  - show `Actualizar publicación` and `Cancelar edición`;
  - hide `Guardar borrador` and `Previsualizar`;
  - keep the live canvas visible.
- `Cancelar edición` restores the snapshot and clears edit mode.
- On success, replace the matching saved-template entry in local state, keep its ID/version/status, clear edit mode, and show `Publicación actualizada. Los archivos ya generados se conservan.`
- Clear edit mode when selecting another template, deleting the selected publication, or publishing a draft.

- [ ] **Step 5: Run the focused screen tests and verify they pass**

Run the same command as Step 2.

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add "app/(protected)/utilities/signatures/templates/actions.ts" "app/(protected)/utilities/signatures/templates/templates-screen.tsx" "app/(protected)/utilities/signatures/templates/templates-screen.test.tsx"
git commit -m "feat: edit published signature templates"
```

### Task 4: Verify, migrate production and deploy

**Files:**
- Test: all affected suites.
- No source changes expected.

- [ ] **Step 1: Run focused tests**

```bash
pnpm exec vitest run src/modules/signatures/templates.test.ts src/modules/signatures/templates.integration.test.ts "app/(protected)/utilities/signatures/templates/templates-screen.test.tsx"
```

- [ ] **Step 2: Run project verification**

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Record the exact pass/fail counts. Re-run any unrelated timeout in isolation before calling the suite green.

- [ ] **Step 3: Apply migration 0097 to production**

Load only `DATABASE_URL` from `.env.production.local` without printing it, then run:

```bash
pnpm db:migrate
```

Verify that the function body contains `app.signature_template_override` and that published deletion still fails.

- [ ] **Step 4: Push and deploy**

```bash
git push origin dev
git checkout master
git merge --ff-only dev
git push origin master
git checkout dev
```

- [ ] **Step 5: Update Graphify**

```bash
graphify update .
```
