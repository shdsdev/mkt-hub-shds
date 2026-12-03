# Signature Request Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Notify active organization administrators inside the app and through browser push when an external signature request is confirmed.

**Architecture:** Extend the existing internal notification type system with `signature_request_received`, target only active `ADMIN` profiles, and preserve the existing `/notifications` inbox. Add per-user/per-device Web Push subscriptions, a manually enabled browser-notification control, a Service Worker, and server-side VAPID delivery triggered after the internal notification is persisted.

**Tech Stack:** Next.js, React, TypeScript, Drizzle/Postgres, Supabase auth, Web Push/VAPID, Service Worker, Vitest.

**Spec:** Approved in conversation: internal notification plus browser notification for active organization administrators.

## Global Constraints

- Only active users with role `ADMIN` receive signature request notifications.
- Internal notifications remain persisted even if browser permission is denied or push delivery fails.
- Browser permission is requested only after the user explicitly activates notifications.
- Web Push requires HTTPS, VAPID configuration, and a registered Service Worker.
- Push subscriptions are scoped to the authenticated user and organization and can be removed when the browser reports them expired.
- Notification delivery is idempotent by request ID and notification type.

## Review Focus

- Confirming one request creates one internal notification per active admin.
- A non-admin or disabled admin receives neither notification channel.
- Permission denial leaves internal notifications working and does not show repeated prompts.
- Multiple browser devices for one admin each receive the push.
- Expired push subscriptions are deleted after a `404`/`410` response.
- Duplicate confirmation/realtime retries do not duplicate internal notifications or push delivery.

### Task 1: Extend notification persistence and admin targeting

**Files:**
- Modify: `src/modules/notifications/db.ts`
- Modify: `src/modules/notifications/service.ts`
- Modify: `src/modules/notifications/index.ts`
- Modify: `src/modules/users/db.ts` usage through existing profile table
- Create: `drizzle/0094_signature_request_notifications.sql`
- Modify: `drizzle/meta/_journal.json`
- Test: `src/modules/notifications/service.test.ts`

- [ ] Add `signature_request_received` to the internal notification enum and add migration `0094`.
- [ ] Add active-admin recipient lookup scoped by organization.
- [ ] Allow signature-request notifications without event-registration locking.
- [ ] Add tests for admin-only targeting, dedupe, and persistence independent of push delivery.

### Task 2: Emit the notification when confirmation succeeds

**Files:**
- Modify: `src/modules/signatures/external-requests.ts`
- Modify: `src/modules/signatures/index.ts`
- Test: `src/modules/signatures/external-request-confirmation.test.ts`

- [ ] Add a failing test for notification emission after a successful confirmation.
- [ ] Create the internal notification using the confirmed request ID, requester/person label, and `/utilities/signatures/requests`.
- [ ] Keep confirmation atomic and avoid emitting on failed or duplicate confirmation.

### Task 3: Add Web Push subscription persistence and delivery

**Files:**
- Modify: `src/modules/notifications/db.ts`
- Modify: `src/modules/notifications/service.ts`
- Create: `src/modules/notifications/push.ts`
- Create: `drizzle/0095_browser_push_subscriptions.sql`
- Modify: `drizzle/meta/_journal.json`
- Modify: `package.json`
- Modify: `.env.example`
- Test: `src/modules/notifications/push.test.ts`

- [ ] Add a subscription table keyed by user, organization, and endpoint.
- [ ] Add VAPID environment variables for public key, private key, and subject.
- [ ] Implement save/remove/list subscription operations and server-side `web-push` delivery.
- [ ] Delete subscriptions on `404`/`410`; preserve them for transient failures.
- [ ] Add unit tests for payload construction and expired-subscription cleanup.

### Task 4: Add browser activation UI and Service Worker

**Files:**
- Create: `public/push-sw.js`
- Create: `app/(protected)/notifications/browser-notifications.tsx`
- Modify: `app/(protected)/notifications/page.tsx`
- Modify: `app/(protected)/notifications/actions.ts`
- Test: `app/(protected)/notifications/browser-notifications.test.tsx`

- [ ] Register the Service Worker and request permission only from the explicit `Activar notificaciones` button.
- [ ] Convert the browser `PushSubscription` to JSON and save it through an authenticated server action.
- [ ] Show clear enabled, denied, unsupported, and error states.
- [ ] Handle notification clicks by opening `/utilities/signatures/requests`.
- [ ] Add tests proving activation is user-triggered and denied permission is handled without breaking the inbox.

### Task 5: Integrate push delivery and verify

**Files:**
- Modify: `src/modules/notifications/service.ts`
- Modify: `src/modules/signatures/external-requests.ts`
- Test: existing notification and signature suites

- [ ] Send push only for newly inserted `signature_request_received` rows.
- [ ] Ensure internal persistence succeeds even when VAPID configuration is absent.
- [ ] Run focused tests, full tests, ESLint, typecheck, database migrations, and production build.
