# Signature Settings and Template Cleanup

## Goal

Make signature configuration safer to maintain by allowing deletion of unused companies/catalog values, keeping only the latest draft per company/product, allowing published template deletion, and placing saved templates below the editable template configuration.

## Approved Behavior

### Companies

- The company list exposes a delete action.
- Deletion is organization-scoped.
- Deletion is blocked when the company is referenced by collaborators, collaborator-company links, templates, template versions, or other protected signature records.
- The UI displays a Spanish explanation naming the dependency category and relevant records when available.
- An unused company can be deleted.

### Positions and Areas

- Each catalog value exposes a delete action.
- Deletion is organization-scoped.
- A position or area used by a collaborator profile cannot be deleted.
- The UI explains which collaborator records prevent deletion.
- An unused catalog value can be deleted.

### Drafts

- There is only one retained draft per company/product template.
- Saving a draft updates the current draft instead of creating another draft version.
- Existing older draft rows are removed or archived as part of the same transaction.
- Published versions are not removed when a draft is saved.

### Published Templates

- A published template version can be deleted manually.
- Deleting a published version does not delete generated PNG artifacts or historical generation jobs.
- Deleting the publication is organization-scoped and requires the version to be a published record.
- The UI asks for confirmation before deletion and refreshes the saved-template list after success.

### Layout

- The saved-template container moves below the editable template configuration controls.
- It remains associated with the selected company and product.
- It does not interrupt the editor's field controls or preview actions.

## Error Handling

- Server actions enforce every deletion rule; disabled UI controls are not a security boundary.
- Errors are shown in Spanish and distinguish:
  - company in use;
  - position/area in use;
  - invalid or unavailable template version;
  - publication deletion failure.
- Cross-organization IDs are treated as unavailable.

## Testing

- Unused company deletion succeeds.
- Company deletion is rejected when collaborators or templates reference it.
- Unused position/area deletion succeeds.
- Catalog deletion is rejected when collaborator profiles reference it.
- Saving twice leaves one draft for the company/product.
- Saving a draft preserves published versions.
- Published version deletion succeeds and does not delete generation artifacts.
- Cross-organization deletion attempts are rejected.
- The saved-template container renders below the editable controls.

## Scope

Included:

- Server-side deletion actions and dependency checks.
- Latest-draft cleanup.
- Published-version deletion.
- Spanish errors and confirmation UI.
- Saved-template layout change.

Not included:

- Cascading deletion of collaborators, jobs, artifacts, or companies.
- Deleting generated files when a template is deleted.
- Changing template rendering or generation output.
