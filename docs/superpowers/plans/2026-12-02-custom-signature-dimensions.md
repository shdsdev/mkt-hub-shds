# Custom Signature Dimensions

Approved scope: separate product from output size, offer signature presets 400×100, 600×150, 600×200 and custom width/height; retain 1080×1080 as the profile preset.

## Constraints
- Reuse the existing per-company/product draft and immutable publications; no database migration.
- Dimensions are integer pixels from 1 to 4096 per side, within existing renderer limits.
- Never scale/reposition text fields or stretch/crop a mismatched background automatically.
- Reject canvas changes that put existing fields outside its bounds.
- Read authorized background metadata, show an exact-size requirement, and check again on the server before saving or publishing.

## Tasks
- [x] Add regression tests for presets, custom bounds, preserved fields, background mismatch and server authorization.
- [x] Implement client-safe dimension helpers, size controls, and background metadata checks.
- [x] Connect the editor and server action validation while preserving saved scenes.
- [x] Verify targeted tests, lint, typecheck, full suite, build, and disposable PostgreSQL persistence.

## Verification results
- Targeted editor/dimension/action tests: 25 passed.
- Full suite: 1878 passed, 29 skipped (database tests require the disposable harness).
- Typecheck, targeted ESLint, and production build passed.
- Disposable PostgreSQL: 15 passed, 1 failed on both runs. New custom-dimension persistence/publication test passed.
- Remaining failure: `templates.integration.test.ts > allows only one concurrent publication to win` expects both concurrent requests to fulfill, but one rejects. The existing publication implementation independently computes the next version without serialization. No publication persistence logic was changed for this feature.
- Authenticated visual browser verification remains unavailable; the isolated browser redirects to login.
- Graphify updated; SQL extraction remains unavailable because tree_sitter_sql is not installed.
