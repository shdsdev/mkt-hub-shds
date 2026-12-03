# Event Contact Sync Implementation Plan

**Goal:** Synchronize all valid event registrants and companions into the organization-scoped Email Marketing audience without duplicate contacts, accidental subscriptions, or loss of administrator corrections.

**Architecture:** Email Marketing owns contact identity and event provenance. Events exposes a small registration-contact DTO instead of exposing ORM tables. Contacts are deduplicated by normalized email within an organization; event-specific status, source, UTM values, and registration data remain in the contact-event relation. Historical synchronization runs through an authenticated administrator action with preview and idempotent writes.

**Tech Stack:** Next.js 16.3.4, React 19, TypeScript, Drizzle ORM, PostgreSQL/Supabase, Zod, Vitest.

## Global Constraints

- All registration records and companions are imported, including pending, waitlisted, confirmed, and cancelled records.
- Only explicit individual marketing consent permits campaign delivery.
- A companion never inherits the primary attendee's consent.
- Unsubscribed and suppressed contacts are never silently reactivated.
- Different email addresses remain separate contacts; no automatic person merging.
- Manual corrections are protected per field; empty registration values never erase profile data.
- Newer non-empty registration data wins only when the field is not manually protected.
- Event provenance is automatic and filterable through contact-event membership, not automatic tags.
- Historical synchronization supports one event, multiple events, or all events and is previewable before execution.

### Task 1: Contact profile protection

- Modify `src/modules/email-marketing/db.ts` with JSONB metadata for protected profile fields.
- Modify `src/modules/email-marketing/service.ts` so manual edits protect only fields explicitly edited and registration sync uses newest non-empty values.
- Add a migration for the metadata column.
- Test protected fields, empty values, consent preservation, and normalized email deduplication.

### Task 2: Automatic registration synchronization

- Add an Events public DTO for all attendees in a saved registration.
- Update `app/events/[id]/actions.ts` to synchronize primary attendees and companions after registration commit.
- Store event status, registration source, UTM values, interests, and client brands in the event relation snapshot.
- Test primary/companion consent boundaries and idempotent repeated registration sync.

### Task 3: Historical synchronization

- Add an Events service query returning registration-contact DTOs scoped by organization and selected event IDs.
- Add Email Marketing preview and synchronization services with counts for new, existing, updated, pending, and excluded contacts.
- Add an admin-only server action and a contacts-page control for event selection and preview/confirmation.
- Test selection scoping, idempotency, retries, and no campaign delivery for pending contacts.

### Task 4: Verification

- Run targeted Email Marketing and Events tests.
- Run migration check, lint, typecheck, full tests, and production build.
- Keep unrelated QR worktree changes out of the implementation commit.
