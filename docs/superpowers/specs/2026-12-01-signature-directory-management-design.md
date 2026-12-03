# Signature Directory Management Design

## Goal

Improve the signature directory by separating collaborator names, centralizing catalog and company administration in Settings, and presenting collaborator creation/editing in an accessible modal.

## Decisions

### Collaborator names

Persist `givenName`, `paternalSurname`, and nullable `maternalSurname` on collaborators. Keep `fullName` as a derived compatibility field containing the normalized display name.

The canonical name normalizer trims whitespace, lowercases words, and uppercases the first Unicode letter after the beginning or whitespace. It preserves accents and produces:

`givenName paternalSurname maternalSurname`

Existing records with only `fullName` remain readable. Their split fields are nullable until edited, and imports continue accepting `fullName`; new form submissions use the split fields.

### Catalogs and companies

The Settings screen will own creation of position catalog entries, department catalog entries, and companies. Collaborator forms only select existing active entries and associate companies. Existing organization-scoped uniqueness and authorization rules remain in force.

Company creation requires a non-empty code and name. Codes are normalized for comparison but the stored display value is trimmed. Existing companies remain available; adding more does not alter historical collaborator-company links.

### Collaborator modal

The current inline `CollaboratorForm` becomes a dialog opened by the existing New/Edit buttons. It will:

- use the native dialog pattern already supported by the project, or the existing dialog primitive if available;
- focus the heading or first invalid control on open;
- close via Cancel, Escape, and the close button;
- restore focus to the triggering button;
- preserve existing form validation, pending state, and server actions;
- keep company associations and catalog selection inside the collaborator workflow.

## Data flow

The server returns split name fields, `fullName`, companies, and catalogs. The form normalizes values before submit; the service normalizes again before persistence so imports and non-browser callers receive the same behavior. The client derives `fullName` for preview and list display from the persisted response.

## Compatibility and migration

A forward migration adds the three name columns as nullable, backfills `givenName` from the first word and `paternalSurname` from the second word where possible, and leaves ambiguous names in `fullName` until an administrator edits them. No published signature artifact or historical snapshot is rewritten.

## Verification

Tests cover Unicode capitalization, empty maternal surname, legacy full-name compatibility, duplicate companies/catalogs, modal open/close behavior, and preservation of organization-scoped authorization.
