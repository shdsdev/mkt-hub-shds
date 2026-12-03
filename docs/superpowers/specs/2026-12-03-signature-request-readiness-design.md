# Signature Request Generation Readiness

## Goal

Prevent administrators from approving an external signature request line when its company configuration cannot generate the requested products.

## Context

The external request inbox returns one row per company line. A single request can contain the same collaborator for multiple companies, so each line must be validated independently.

Generation already validates published template versions in `previewGeneration`, but that validation happens only after an administrator approves a line and starts generation. The inbox needs to surface the same readiness information before approval.

## Approved Behavior

- A company line is approvable only when every requested product has a published template and every referenced visual asset required by those templates is available.
- When a prerequisite is missing, the line's `Aprobar` action is disabled.
- The line displays a clear Spanish explanation of every missing prerequisite.
- Other company lines in the same request remain independently actionable.
- Server-side approval validation is mandatory; disabling a client button is not a security boundary.
- Existing generation-time validation remains as defense in depth.

## Readiness Model

Add a server-owned readiness result for each inbox line:

```ts
type ExternalRequestLineReadiness =
  | { ready: true }
  | {
      ready: false;
      missing: Array<"signature_template" | "profile_template" | "background_asset">;
    };
```

The result is derived from the line's company, requested products, published template versions, and referenced assets. It must be organization-scoped.

The inbox row exposes this result so the client renders, without reimplementing database checks.

## User Experience

For a ready line:

- Show the current status badge and active `Aprobar` button.

For a blocked line:

- Keep the line visible.
- Disable `Aprobar`.
- Show an error-styled message such as:
  - `No se puede aprobar: falta publicar la plantilla de Firma.`
  - `No se puede aprobar: falta configurar el fondo de la plantilla.`
- Keep `Solicitar corrección` and `Rechazar` available.
- Do not block other companies in the same request.

The group-level request card remains grouped by `requestId`; readiness is displayed per company line.

## Server Flow

1. `getExternalRequestInbox` loads line data and computes readiness for each line.
2. `RequestInbox` renders readiness and disables approval when `ready` is false.
3. `decideExternalRequestLine` rechecks readiness inside the organization-scoped server operation before changing a pending/correction line to `approved`.
4. If readiness changed after page load, the server rejects approval with the same Spanish explanation.
5. `generateExternalRequestLine` and `previewGeneration` keep their existing validation.

## Error Handling

- Missing templates are reported by product: Firma and/or Perfil.
- Missing background assets are reported separately.
- Missing or inaccessible records from another organization are treated as unavailable, never exposed across tenant boundaries.
- The UI must display the server error returned by the action.

## Testing

Add or update tests for:

- A line with all requested published templates and valid assets is ready.
- Missing Firma template blocks approval with the expected message.
- Missing Perfil template blocks approval with the expected message.
- Missing background asset blocks approval.
- A server-side approval attempt is rejected when readiness is false.
- Two lines in one request can have different readiness states and remain independent.
- Existing generation validation still rejects incomplete configuration.

## Scope

Included:

- Readiness derivation and organization scoping.
- Inbox display and disabled approval state.
- Server-side approval guard.
- Unit and component regression tests.

Not included:

- Automatically creating templates or assets.
- Changing the template editor.
- Changing the external requester form.
- Changing generation output or delivery behavior.
