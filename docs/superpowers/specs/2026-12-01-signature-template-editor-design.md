# Signature Template Editor UX Design

## Goal

Make the corporate signature template editor usable for real template creation:
administrators can position fields directly on the preview, add and remove
available collaborator fields, manage assets safely, and configure generation
defaults.

## Scope

### Visual editor

- The preview is the primary editing surface.
- Existing text fields can be dragged with pointer or touch input.
- A selected field can be resized from handles while remaining inside the
  canvas bounds.
- Keyboard arrows move the selected field; `Shift` moves it by a larger step.
- The existing numeric controls remain available for precise editing.
- Dragging and resizing update only local draft state until the administrator
  saves.

### Field management

- `+ Add field` lists only the existing collaborator fields:
  `fullName`, `employeeNumber`, `email`, `position`, `department`, `phone`, and
  `companyName`.
- A field may appear at most once in a scene.
- Each field can be selected, renamed through its data-field selection, styled,
  and removed.
- Removing a field is local draft state until save.
- If no field is selected, the panel explains how to select or add one.

### Asset management

- The asset area becomes a collapsible accordion.
- Backgrounds and fonts are displayed in separate groups with filenames and
  type labels.
- Each asset has a delete action with a confirmation step.
- Deletion is allowed only when the asset is not referenced by a draft or
  published template; published-template references are never broken.
- The server validates organization ownership before deletion and removes
  Storage bytes only after metadata deletion is safe.

### Configuration

- Add `/utilities/signatures/settings`.
- Settings include default delivery mode, default channel, and maximum batch
  size.
- Automatic delivery remains local/simulated until a production provider is
  configured.
- Navigation links to the new page instead of showing “Coming soon”.

## Architecture

- Keep `TemplateScene` as the canonical persisted representation.
- Add client-only geometry helpers for pointer-to-canvas coordinate conversion,
  clamping, field movement, resizing, and available-field calculation.
- Keep server actions organization-scoped and route all module imports through
  `src/modules/signatures/index.ts`.
- Add asset deletion to the signature asset service with reference checks.
- Reuse `signatureSettings` for configuration reads and updates.
- Do not change the published-version immutability model.

## Interaction and accessibility

- Every field remains keyboard focusable and has an accessible name.
- Dragging is an enhancement; keyboard and numeric controls provide a complete
  non-pointer alternative.
- Resize handles expose the selected field and current dimensions.
- Add, delete, upload, save, and settings actions announce results through a
  status region.
- Asset deletion uses a native confirmation dialog or existing project dialog
  pattern and returns focus to the triggering control when dismissed.
- Accordion state does not hide the active form controls from the accessibility
  tree when expanded.

## Error handling

- Out-of-bounds movement and resize are clamped, never persisted as invalid
  coordinates.
- Duplicate field attempts are rejected in the UI and revalidated before save.
- Deleting a referenced asset returns a clear Spanish error and leaves both
  metadata and Storage unchanged.
- Invalid settings are rejected server-side with field-level feedback.

## Verification

- Unit tests cover geometry clamping, field availability, duplicate prevention,
  and scene updates.
- Service tests cover organization ownership and referenced-asset deletion.
- Settings tests cover validation and organization scoping.
- Browser QA covers drag, keyboard movement, add/remove field, accordion
  behavior, safe deletion, and settings persistence.
