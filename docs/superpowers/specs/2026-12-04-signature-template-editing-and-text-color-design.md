# Signature Template Editing and Text Color

## Goal

Allow editors to choose the text color for each template field and to edit an already published template in place, replacing the published payload without creating a new version.

## Approved Behavior

### Text color

- The selected-field panel exposes a `Color del texto` control.
- The control has a native color input and shows the current HEX value.
- Changing the color updates the field immediately in the visual canvas.
- The color is persisted in the existing `TextField.color` value.
- Server-rendered previews and generated files use the same color.
- No database migration is required for this change.

### Editing a published template

- Selecting a published template loads its scene into the editor and enters published-edit mode.
- In published-edit mode the primary action is `Actualizar publicación`.
- Updating replaces the current published row in place:
  - same template-version ID;
  - same version number;
  - updated scene, background, dimensions, name and SHA-256;
  - `publishedAt` is refreshed.
- The previous published payload is intentionally lost. This was explicitly approved.
- Existing generated PNG artifacts are not modified or deleted.
- Completed job items keep their stored artifact and remain downloadable.
- Future generations and external-request readiness checks use the updated publication.

## Safety Rules

- A published version can only be updated by an authenticated signature administrator of the same organization.
- The version must exist, belong to the organization and have status `published`.
- The update is blocked while any generation item that references that version is `pending` or `processing`.
- The block message is Spanish and explains that the template cannot change during an active generation.
- Template deletion rules remain unchanged.
- Physical deletion of published versions remains blocked.

## Database Protection

Published versions are protected by the `signature_template_versions_immutable` trigger. The implementation will:

- add a narrowly scoped override that only accepts updates when the transaction sets `app.signature_template_override = 'on'`;
- keep DELETE blocked for published and archived versions;
- keep the payload immutable outside that explicit transaction;
- perform the override inside the same transaction that validates ownership, status and active-generation checks.

A new migration adds or replaces the trigger function. No table columns are added.

## UI Behavior

- Draft selection keeps the existing actions: `Guardar borrador`, `Previsualizar`, `Publicar`.
- Published selection switches the primary action to `Actualizar publicación`.
- In published-edit mode, `Guardar borrador` and server preview are hidden to avoid creating a second draft by accident.
- A `Cancelar edición` action restores the last saved published scene.
- Successful update shows: `Publicación actualizada. Los archivos ya generados se conservan.`
- Server errors are shown in Spanish beside the actions.
- The live canvas continues to be the visual preview while editing a publication.

## Testing

Add or update tests for:

- changing a field color updates the scene and the editor canvas;
- color persists through draft save and server rendering;
- updating a published template keeps the same version ID and version number;
- updating changes scene, name, dimensions and hash;
- updating a published template with an active generation item is rejected;
- published deletion remains rejected by the database protection;
- a non-admin or cross-organization update is rejected;
- generated artifacts are not deleted by the update;
- the UI switches to `Actualizar publicación` and hides draft-only actions for published templates;
- `Cancelar edición` restores the saved scene.

## Scope

Included:

- Field text-color control.
- In-place published-template update.
- Narrow database override and migration.
- Spanish errors and UI state changes.
- Focused regression tests.

Not included:

- Version history for overwritten publications.
- Undo for overwritten payloads.
- Editing archived versions.
- Batch template editing.
- Changes to generated artifact retention.
