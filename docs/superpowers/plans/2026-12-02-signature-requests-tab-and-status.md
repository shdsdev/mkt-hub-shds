# Pestaña de solicitudes y estados visuales de firmas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrar la pestaña Solicitudes en la navegación de firmas y hacer que los estados y la acción de generación sean visibles y completamente en español.

**Architecture:** Mantener la navegación existente en `CollaboratorsScreen`, agregando el enlace de solicitudes en el mismo componente para no introducir una abstracción innecesaria. En `RequestInbox`, centralizar las etiquetas y clases visuales de estado en funciones constantes y aplicar estilos semánticos al badge y al botón de generación.

**Tech Stack:** Next.js App Router, React, TypeScript, Tailwind CSS, Vitest, Testing Library-style DOM assertions.

**Spec:** `docs/superpowers/specs/2026-12-02-signature-requests-tab-and-status-design.md`

## Global Constraints

- La pestaña **Solicitudes** debe aparecer después de **Colaboradores**.
- Los estados técnicos deben mostrarse con etiquetas en español.
- `signature` debe mostrarse como **Firma** y `profile` como **Perfil**.
- El badge **Aprobada** debe usar un tratamiento visual verde visible en temas claro y oscuro.
- La acción aprobada debe mostrar solamente **Generar archivo**, con contraste, foco visible y estado de carga/deshabilitado.
- No cambiar la lógica de persistencia ni el flujo de aprobación/generación.

## Review Focus

- Una línea `approved` debe mostrar **Aprobada**, no `approved`, y debe conservar contraste en tema oscuro; cubrirlo en la prueba de `RequestInbox`.
- Una línea `generating` o `generated` no debe mostrar un botón de generación accionable; cubrirlo en la prueba de `RequestInbox`.
- Una línea con productos `signature` y `profile` debe mostrar **Firma y Perfil**; cubrirlo en la prueba de `RequestInbox`.
- La navegación debe conservar el orden existente y colocar **Solicitudes** inmediatamente después de **Colaboradores**; cubrirlo en la prueba de `CollaboratorsScreen`.
- Los botones de decisión deben seguir funcionando y mantener sus textos en español; conservar las aserciones existentes y añadir una prueba de etiquetas.

---

### Task 1: Agregar Solicitudes a la navegación del generador

**Files:**
- Modify: `app/(protected)/utilities/signatures/collaborators/collaborators-screen.tsx:46-52`
- Test: `app/(protected)/utilities/signatures/collaborators/collaborators-screen.test.tsx`

**Interfaces:**
- Consumes: navegación actual con enlaces a Plantillas, Generaciones, Historial y Configuración.
- Produces: enlace visible `Solicitudes` con `href="/utilities/signatures/requests"` ubicado inmediatamente después de Colaboradores.

- [ ] **Step 1: Write the failing test**

Añadir una prueba que monte `CollaboratorsScreen`, consulte la navegación con
`aria-label="Secciones del generador"` y compruebe que los textos de sus enlaces
sean, en orden:

```text
Colaboradores, Solicitudes, Plantillas, Generaciones, Historial, Configuración
```

También comprobar que el enlace Solicitudes tenga
`href="/utilities/signatures/requests"`.

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
pnpm exec vitest run "app/(protected)/utilities/signatures/collaborators/collaborators-screen.test.tsx"
```

Expected: FAIL porque la navegación actual no contiene Solicitudes.

- [ ] **Step 3: Implement the navigation link**

Modificar únicamente el `<nav>` existente para insertar:

```tsx
<Link href="/utilities/signatures/requests" ...>Solicitudes</Link>
```

inmediatamente después del badge Colaboradores, reutilizando las clases de los
enlaces existentes.

- [ ] **Step 4: Run test to verify it passes**

Run the same Vitest command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/(protected)/utilities/signatures/collaborators/collaborators-screen.tsx" "app/(protected)/utilities/signatures/collaborators/collaborators-screen.test.tsx"
git commit -m "feat: add requests tab to signature navigation"
```

### Task 2: Traducir estados y productos de la bandeja

**Files:**
- Modify: `app/(protected)/utilities/signatures/requests/request-inbox.tsx`
- Test: `app/(protected)/utilities/signatures/requests/request-inbox.test.tsx`

**Interfaces:**
- Consumes: `ExternalRequestInboxRow.lineStatus` y `products`.
- Produces: funciones locales `getLineStatusLabel(status: string): string` y
  `getProductLabel(product: string): string` para texto visible en español.

- [ ] **Step 1: Write the failing tests**

Extender la prueba existente para montar una fila aprobada con ambos productos y
comprobar:

```text
La tarjeta contiene "Aprobada".
La tarjeta no contiene "approved".
La tarjeta contiene "Firma y Perfil".
La tarjeta no contiene "signature".
```

Añadir también una fila `generating` y comprobar que el badge contenga
`Generando`.

- [ ] **Step 2: Run tests to verify they fail**

Run:

```bash
pnpm exec vitest run "app/(protected)/utilities/signatures/requests/request-inbox.test.tsx"
```

Expected: FAIL porque el componente imprime los valores técnicos sin traducir.

- [ ] **Step 3: Implement translation maps**

En `request-inbox.tsx`, añadir mapas exhaustivos para los estados conocidos:

```text
pending → Pendiente
approved → Aprobada
rejected → Rechazada
correction_required → Corrección solicitada
generating → Generando
generated → Generada
failed → Fallida
```

Usar `getLineStatusLabel` con fallback legible para estados desconocidos y
`getProductLabel` para convertir `signature` a `Firma` y `profile` a `Perfil`.
Renderizar los productos con `" y "` entre etiquetas traducidas.

- [ ] **Step 4: Run tests to verify they pass**

Run the same Vitest command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/(protected)/utilities/signatures/requests/request-inbox.tsx" "app/(protected)/utilities/signatures/requests/request-inbox.test.tsx"
git commit -m "feat: translate external request labels"
```

### Task 3: Mejorar badge y acción de generación

**Files:**
- Modify: `app/(protected)/utilities/signatures/requests/request-inbox.tsx`
- Test: `app/(protected)/utilities/signatures/requests/request-inbox.test.tsx`

**Interfaces:**
- Consumes: estado traducido de Task 2 y la función existente `generate`.
- Produces: badge con clases semánticas por estado y botón visible `Generar archivo`.

- [ ] **Step 1: Write the failing tests**

Extender las pruebas para comprobar que una fila `approved`:

- Renderiza un badge cuyo texto sea `Aprobada`.
- Tiene clases que incluyan `bg-emerald` y `text-emerald`.
- Renderiza un botón con texto `Generar archivo`.
- El botón no esté deshabilitado mientras la fila siga aprobada.

Añadir una comprobación para `generating` o `generated` que confirme que el
botón no sea accionable.

- [ ] **Step 2: Run tests to verify they fail**

Run:

```bash
pnpm exec vitest run "app/(protected)/utilities/signatures/requests/request-inbox.test.tsx"
```

Expected: FAIL porque el botón actual se llama Generar, usa `secondary` y el
badge no tiene clases verdes.

- [ ] **Step 3: Implement visual state helpers**

Añadir una función local `getLineStatusClass(status: string): string` que
aplique al menos:

- `approved`: `border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300`
- `rejected` y `failed`: clases destructivas.
- `correction_required`: clases ámbar.
- `generating` y `generated`: clases azules o primarias.
- fallback: clases neutrales.

Aplicar las clases al badge y cambiar el botón aprobado a:

```tsx
<Button type="button" size="sm" variant="default" ...>
  {pending ? "Generando…" : "Generar archivo"}
</Button>
```

Aplicar al botón clases explícitas de acción positiva, por ejemplo
`bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-emerald-500
dark:hover:bg-emerald-400`, sin eliminar los estilos de `focus-visible` y
`disabled` provistos por `Button`.

- [ ] **Step 4: Run tests to verify they pass**

Run the same Vitest command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/(protected)/utilities/signatures/requests/request-inbox.tsx" "app/(protected)/utilities/signatures/requests/request-inbox.test.tsx"
git commit -m "feat: style external request statuses"
```

### Task 4: Verificación integral

**Files:**
- No production files expected.
- Verify: all files changed by Tasks 1-3.

- [ ] **Step 1: Run focused tests**

```bash
pnpm exec vitest run "app/(protected)/utilities/signatures/collaborators/collaborators-screen.test.tsx" "app/(protected)/utilities/signatures/requests/request-inbox.test.tsx"
```

Expected: all focused tests pass.

- [ ] **Step 2: Run typecheck and lint**

```bash
pnpm typecheck
pnpm exec eslint "app/(protected)/utilities/signatures/collaborators/collaborators-screen.tsx" "app/(protected)/utilities/signatures/collaborators/collaborators-screen.test.tsx" "app/(protected)/utilities/signatures/requests/request-inbox.tsx" "app/(protected)/utilities/signatures/requests/request-inbox.test.tsx"
```

Expected: exit code 0 with no ESLint errors.

- [ ] **Step 3: Run the full suite and build**

```bash
pnpm exec vitest run --passWithNoTests --testTimeout=15000
pnpm build
```

Expected: all tests pass and the production build completes successfully.

- [ ] **Step 4: Update the project graph**

```bash
graphify update .
```

Expected: graphify reports the updated graph without source extraction errors
for the modified TypeScript files.

- [ ] **Step 5: Commit verification changes if needed**

If verification updates generated tracked graph artifacts, commit only those
expected generated changes:

```bash
git status --short
git add graphify-out/
git commit -m "chore: update project graph"
```
