# Controles de correo y selección visual para solicitudes externas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reducir la escritura manual en el formulario público y reemplazar empresa, productos y dominios por controles visuales consistentes con el proyecto.

**Architecture:** Crear un componente cliente reutilizable `EmailDomainField` que mantenga el valor externo como correo completo, pero presente usuario y dominio por separado con sugerencias configurables. Integrarlo tanto en los correos empresariales como en el correo del solicitante. Reutilizar `Select` y `Checkbox` existentes, sin modificar sus estilos globales ni el flujo de envío.

**Tech Stack:** Next.js App Router, React, TypeScript, Base UI Select, componente `Checkbox` del proyecto, Tailwind CSS, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-external-request-email-controls-design.md`

## Global Constraints

- El formulario aceptará tanto usuario + dominio como pegar/escribir un correo completo.
- Los dominios sugeridos provendrán de `data.settings.authorizedDomains`.
- Si no hay dominios configurados, el correo conservará un campo completo como fallback.
- Los checkboxes deben usar el componente `Checkbox` existente, con las clases `check` y `ck-10`.
- El selector de empresa y el selector de dominio deben usar `SelectTrigger`, `SelectValue`, `SelectContent` y `SelectItem`.
- El servidor continúa validando dominios, empresas y productos; el cliente no reemplaza esa validación.
- El modal de envío, éxito y error existente debe conservarse.

## Review Focus

- Pegar `daniel.espinoza@shadesdemexico.com` debe separar correctamente usuario y dominio sin duplicar `@`; cubrirlo en `EmailDomainField`.
- Cambiar el dominio después de escribir el usuario debe conservar la parte local y cambiar solo el dominio; cubrirlo en `EmailDomainField`.
- Un correo empresarial y el correo del solicitante deben usar la misma configuración de dominios, pero mantener estados independientes; cubrirlo en `request-form.test.tsx`.
- Una persona con Firma y Perfil debe conservar ambos productos y poder desmarcarlos usando el checkbox existente; cubrirlo en `request-form.test.tsx`.
- Con dominios vacíos, el usuario debe poder capturar un correo completo; cubrirlo en `EmailDomainField`.

---

### Task 1: Crear el control reutilizable de correo y dominio

**Files:**
- Create: `app/request/signatures/[token]/email-domain-field.tsx`
- Test: `app/request/signatures/[token]/email-domain-field.test.tsx`

**Interfaces:**
- Produces:

```ts
type EmailDomainFieldProps = {
  label: string;
  value: string;
  domains: string[];
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
};
```

- Consumes: `Input` de `@/components/ui/input` y `Select` de
  `@/components/ui/select`.

- [ ] **Step 1: Write the failing tests**

Crear pruebas para:

1. Renderizar usuario y dominio, seleccionar un dominio sugerido y emitir
   `daniel.espinoza@shadesdemexico.com`.
2. Pegar un correo completo y conservar usuario y dominio separados.
3. Cambiar el dominio sin modificar la parte local.
4. Con `domains=[]`, mostrar un campo de correo completo y emitir el valor
   escrito sin exigir un selector de dominio.

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm exec vitest run "app/request/signatures/[token]/email-domain-field.test.tsx"
```

Expected: FAIL porque el componente aún no existe.

- [ ] **Step 3: Implement `EmailDomainField`**

Implementar el componente como cliente:

- Normalizar dominios quitando un `@` inicial.
- Separar el valor en `localPart` y `domain` cuando contenga `@`.
- Mantener un campo completo cuando no existan dominios configurados.
- Si el usuario pega un correo completo, actualizar ambos fragmentos.
- Emitir siempre el correo completo mediante `onChange`.
- Mostrar sugerencias compactas debajo del control usando botones accesibles,
  no tarjetas seleccionables.
- Usar el `Select` existente para el dominio.

- [ ] **Step 4: Run tests to verify they pass**

Ejecutar el mismo comando. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/request/signatures/[token]/email-domain-field.tsx" "app/request/signatures/[token]/email-domain-field.test.tsx"
git commit -m "feat: add email domain suggestions"
```

### Task 2: Integrar dominios en correos empresariales y del solicitante

**Files:**
- Modify: `app/request/signatures/[token]/request-form.tsx`
- Test: `app/request/signatures/[token]/request-form.test.tsx`

**Interfaces:**
- Consumes: `EmailDomainField` de Task 1 y
  `data.settings.authorizedDomains`.
- Produces: el mismo valor completo `line.email` para colaboradores y `email`
  para el solicitante, sin cambiar el contrato de
  `requestExternalConfirmationAction`.

- [ ] **Step 1: Write the failing tests**

Extender las pruebas del formulario para comprobar:

- Existen dos controles de correo compatibles con dominios sugeridos:
  empresarial y solicitante.
- Seleccionar un dominio en el correo empresarial no cambia el correo del
  solicitante.
- El submit envía el correo completo dentro de `people` y como segundo
  argumento de `requestExternalConfirmationAction`.
- El texto de ayuda indica que el dominio puede seleccionarse.

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm exec vitest run "app/request/signatures/[token]/request-form.test.tsx"
```

Expected: FAIL porque el formulario todavía renderiza inputs de correo
completos independientes.

- [ ] **Step 3: Integrate `EmailDomainField`**

En `request-form.tsx`:

- Importar `EmailDomainField`.
- Pasar `data.settings.authorizedDomains` a cada correo empresarial.
- Pasar la misma lista al correo del solicitante.
- Mantener `line.email` y `email` como strings completos en el estado.
- Mantener `autoComplete="email"` donde sea compatible.
- No cambiar el orden de captura ni la acción del submit.

- [ ] **Step 4: Run tests to verify they pass**

Ejecutar el mismo comando. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/request/signatures/[token]/request-form.tsx" "app/request/signatures/[token]/request-form.test.tsx"
git commit -m "feat: add domain suggestions to request emails"
```

### Task 3: Reemplazar empresa y productos por controles visuales existentes

**Files:**
- Modify: `app/request/signatures/[token]/request-form.tsx`
- Test: `app/request/signatures/[token]/request-form.test.tsx`

**Interfaces:**
- Consumes: `Select` y `Checkbox` existentes.
- Produces: selección de empresa y productos accesible, sin `<select>` ni
  `<input type="checkbox">` nativos renderizados directamente por el formulario.

- [ ] **Step 1: Write the failing tests**

Añadir pruebas para comprobar:

- El formulario no contiene `select` nativo.
- El texto de la empresa seleccionada aparece dentro de un
  `SelectTrigger`.
- Los productos Firma y Perfil usan el marcado visual del componente
  `Checkbox`, incluyendo las clases `check` y `ck-10`.
- Desmarcar Perfil conserva Firma seleccionada.
- El payload enviado contiene únicamente los productos seleccionados.

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm exec vitest run "app/request/signatures/[token]/request-form.test.tsx"
```

Expected: FAIL porque la empresa y los productos todavía usan controles
nativos.

- [ ] **Step 3: Implement the existing visual controls**

- Reemplazar el `<select>` de empresa por `Select`, `SelectTrigger`,
  `SelectValue`, `SelectContent` y `SelectItem`.
- Reemplazar cada checkbox nativo por `Checkbox` de
  `@/components/checkbox`.
- Mantener la animación y las clases `check`/`ck-10`; no crear tarjetas nuevas.
- Mantener la lógica actual de agregar/quitar productos y empresas.
- Conservar labels, nombres accesibles y estados disabled durante el envío.

- [ ] **Step 4: Run tests to verify they pass**

Ejecutar el mismo comando. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "app/request/signatures/[token]/request-form.tsx" "app/request/signatures/[token]/request-form.test.tsx"
git commit -m "feat: use premium request form controls"
```

### Task 4: Verificación integral

**Files:**
- Verify all files changed by Tasks 1-3.

- [ ] **Step 1: Run focused tests**

```bash
pnpm exec vitest run "app/request/signatures/[token]/email-domain-field.test.tsx" "app/request/signatures/[token]/request-form.test.tsx"
```

Expected: all focused tests pass.

- [ ] **Step 2: Run typecheck and lint**

```bash
pnpm typecheck
pnpm exec eslint "app/request/signatures/[token]/email-domain-field.tsx" "app/request/signatures/[token]/email-domain-field.test.tsx" "app/request/signatures/[token]/request-form.tsx" "app/request/signatures/[token]/request-form.test.tsx"
```

Expected: exit code 0 and no ESLint errors.

- [ ] **Step 3: Run the full suite and production build**

```bash
pnpm exec vitest run --passWithNoTests --testTimeout=15000
pnpm build
```

Expected: all tests pass and the production build completes successfully.

- [ ] **Step 4: Update the project graph**

```bash
graphify update .
```

Expected: graphify updates the project graph without errors for the modified
request form files.
