# Signature Generation Modal Implementation Plan

**Goal:** Generate files from one click, show real progress in a blocking modal, and offer downloads without navigating away.

**Approved design:** The native modal blocks the application while processing, shows completed/total files, preserves per-file failures, and offers recovery or exit after a bounded wait. History is automatic. Manual generation never sends email. Automatic mode must not claim email delivery without evidence.

**Architecture:** Keep persisted jobs and isolated rendering. Each authenticated progress request advances at most one item of the selected organization/job using existing atomic claims. Return artifact-backed download links and derive progress from item states, not optimistic job labels. Use sequential requests, a 120-second UI wait limit, and resume the same job after interruption.

**Constraints:** No unrelated work, no template resizing, preserve dropdowns and checkboxes, no new dependencies, no global queue draining in a user request.

## Tasks
- [x] Add failing tests for progress counts, authorization, targeted processing, partial failures, and modal lifecycle/recovery.
- [x] Implement scoped worker advancement and an authenticated progress action.
- [x] Add the native blocking modal and connect the Generate button.
- [x] Verify targeted tests, typecheck, lint, full suite, build, and browser behavior where available.

## Verification and handoff
- Full suite: 1841 passed, 27 skipped. Database integration suites require the explicit disposable test database.
- Typecheck, targeted ESLint, and production build passed.
- Browser reached `/login`; authenticated end-to-end generation and desktop/mobile visual inspection remain unverified.
- Generation identity includes published template versions and frozen collaborator inputs, preventing corrected inputs from returning an obsolete job while retaining double-click deduplication.
- Modal timeout is 120 seconds. Continuing reuses the existing creation promise/job; closing stops further UI-driven advancement and never deletes stored files.
- No automatic email delivery was added or asserted.

## Review focus
- A failed file must not be downloadable or counted as successful.
- Other organizations and unrelated jobs must never be processed by this request.
- Double clicks and resume must not enqueue duplicates.
- Slow/hanging requests must release the UI and retain the job for resumption.
- Closing the modal must stop further progress calls, not delete completed work.
