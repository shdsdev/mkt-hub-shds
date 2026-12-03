# Email Marketing Design

## Goal

Add an organization-scoped Email Marketing module that lives under the Events
experience, supports a global contact database and event-based segments, and
sends manually created campaigns through Resend.

The product takes BillionMail as the reference for campaign operations and
Mautic as the reference for contacts, segments, and future automation. Their
source code, UI assets, and implementation are not copied.

## Approved Scope

The first release includes:

- A global contact database shared across events.
- Contact membership in one or more events.
- Explicit marketing consent and global unsubscribe/suppression state.
- Basic saved segments based on contact, event, and registration attributes.
- Manual campaigns with immediate or scheduled delivery.
- A block-based email builder.
- Basic personalization variables such as first name, event name, and event date.
- Recipient snapshots before delivery.
- Resend delivery through the existing notifications boundary.
- Delivery, permanent bounce, failure, and unsubscribe tracking.
- Administrator-only campaign management and sending.

The first release does not include journeys, lead scoring, A/B testing, SMS,
WhatsApp, a self-hosted mail server, or a complete drag-and-drop editor.

## Architecture

The feature is a new bounded module:

```text
src/modules/email-marketing
  db.ts
  service.ts
  http.ts
  index.ts
```

`email-marketing` owns contact identity, segments, templates, campaigns,
recipient snapshots, and marketing delivery state. Other modules may import only
its `index.ts`, following the existing module-boundary rule.

`src/modules/notifications` remains the provider-facing leaf. It owns the
Resend HTTP integration and provider delivery primitives, but it does not own
segments, campaign business rules, or contact identity. Email Marketing calls
Notifications through a public provider-neutral interface.

The existing `src/modules/campaigns` module is not extended. Its campaigns
group QR/link assets and tracking data, which is a different business concept
from email campaigns.

Events integrates through public interfaces. Event registration creates or
updates a contact when the submitted consent and organization policy permit it,
then records the event relationship. Email Marketing never reads Event ORM
tables directly from service code.

Every Email Marketing table includes `organization_id`. Access is enforced at
the application service boundary using the current organization and the
existing authenticated administrator gate. No new role system is introduced in
the first release.

## Data Model

### `email_contacts`

One row per normalized email address within an organization.

Fields:

- `id` UUID primary key.
- `organization_id` required organization scope.
- `email` original display value.
- `email_normalized` lowercased and trimmed value with a unique organization index.
- `full_name`, `phone`, and `company` nullable profile fields.
- `attributes` JSONB for approved non-relational contact attributes.
- `subscription_status` enum: `subscribed`, `unsubscribed`, `suppressed`, `pending`.
- `consent_source`, `consented_at`, and `unsubscribed_at` nullable audit fields.
- `created_at` and `updated_at` timestamps.

`suppressed` is used for permanent bounces or administrative blocks. An
unsubscribed contact cannot be selected for a marketing campaign until a valid
resubscription flow changes the state.

### `email_contact_events`

Relates one contact to an event and its attendee record.

Fields:

- `contact_id`.
- `event_id` as an external domain identifier validated through the Events public interface.
- `attendee_id` as the source attendee identifier.
- `first_seen_at` and `last_seen_at`.
- `attributes_snapshot` JSONB containing event-specific values useful for segmentation.

The pair `(organization_id, contact_id, event_id)` is unique. This relation is
owned by Email Marketing so global contact queries do not require direct Event
table access.

### `email_segments`

Stores reusable, organization-scoped segment definitions.

Fields:

- `id`, `organization_id`, `name`, and `description`.
- `definition` JSONB validated by a versioned schema.
- `created_by`, `created_at`, and `updated_at`.

The MVP definition supports an allow-list of filters for subscription status,
event membership, event ID, registration status, interests, client brands, and
selected contact attributes. Arbitrary SQL is never accepted from the UI or
API.

### `email_templates`

Stores reusable versioned content created by administrators.

Fields:

- `id`, `organization_id`, `name`, and `status`.
- `content` JSONB representing the block document.
- `html_snapshot` generated email HTML for preview and delivery.
- `version`, `created_by`, `created_at`, and `updated_at`.

Published campaign content is copied into the campaign, so editing a template
does not change a campaign that was already scheduled.

### `email_campaigns`

Stores the campaign lifecycle and configuration.

Fields:

- `id`, `organization_id`, `name`, and `status`.
- `subject`, `preview_text`, and `from_name`.
- `content` JSONB plus generated `html_snapshot`.
- `segment_id` and optional event context.
- `scheduled_at`, `started_at`, `completed_at`, and `cancelled_at`.
- `created_by`, `created_at`, and `updated_at`.

Campaign status is one of `draft`, `scheduled`, `sending`, `sent`, `cancelled`,
or `failed`.

### `email_campaign_recipients`

Stores the immutable recipient snapshot and per-recipient state.

Fields:

- `campaign_id` and `contact_id`.
- `email`, `full_name`, and personalization attributes copied at snapshot time.
- `status`: `pending`, `sent`, `delivered`, `bounced`, `failed`, or `suppressed`.
- `provider_message_id`, `error`, `sent_at`, and `delivered_at`.

The unique pair `(campaign_id, contact_id)` prevents duplicate recipients. A
campaign cannot start until its snapshot exists and the campaign is still
eligible to send.

### `email_delivery_events`

Stores normalized provider events from Resend for audit and metrics.

Fields:

- `organization_id`, `campaign_id`, and optional recipient ID.
- `provider_event_id` with a unique index for webhook idempotency.
- `event_type`, `payload`, and `occurred_at`.

Unknown provider events are retained as `unknown` rather than failing the
webhook handler.

## Contact Synchronization

The registration flow remains the system of record for event registration.
After a successful registration transaction, the application calls a public
Email Marketing synchronization function with:

- Organization ID.
- Event ID and attendee ID.
- Name, email, phone, company, and approved attributes.
- Marketing consent timestamp, if present.
- Registration interests and client-brand values.

The synchronization is idempotent by organization and normalized email. It
updates profile fields only with non-empty values and never changes an explicit
unsubscribe into subscribed status. A later registration with valid consent may
resubscribe a contact only through an explicit policy-approved path; it does not
silently override a global unsubscribe.

CSV and API ingestion are post-MVP extensions and must use the same contact
normalization and consent rules.

## Campaign Workflow

The protected UI exposes a campaign wizard:

1. **Audience**: choose all eligible contacts, an event, or a saved segment.
2. **Content**: create or select a block-based template.
3. **Schedule**: choose send now or a future timestamp with the organization timezone.
4. **Review**: show subject, sender, recipient count, suppressed contacts, preview, and warnings.

The campaign service resolves the segment and creates the recipient snapshot at
the review-to-schedule transition. The snapshot excludes contacts that are
unsubscribed, suppressed, pending without applicable consent, or outside the
organization scope.

The review step must clearly display both eligible and excluded counts. Sending
is blocked when there are no eligible recipients, the content is invalid, the
sender configuration is missing, or the campaign is not owned by the current
organization.

## Email Builder

The first builder uses a versioned block document with these blocks:

- Text.
- Image by approved URL.
- Button with HTTPS destination.
- Divider.
- One- and two-column sections.
- Personalization variable.

The final editor layout is:

- Left panel: available blocks.
- Center panel: responsive email preview.
- Right panel: properties for the selected block.
- Footer actions: save draft, preview, schedule, and send.

The builder sanitizes URLs, escapes user content, validates required block
properties, and generates email-safe HTML on the server. Client preview is not
the authority for content validity.

The editor preserves the existing Hub visual language, premium dropdowns,
animated checkbox states, keyboard focus, disabled states, loading feedback,
and responsive behavior. The HTML editor and full drag-and-drop canvas are
separate later phases, not hidden complexity in the MVP builder.

## Delivery and Resend

Email Marketing prepares a delivery job for a campaign. The job processes
recipient rows in bounded batches and calls the public Notifications sender.
The provider API key and central sender remain server-only environment values.

The delivery process must:

- Claim each recipient idempotently before sending.
- Persist the Resend message ID after success.
- Mark provider or network failures without losing the error.
- Retry transient failures without sending already successful recipients again.
- Mark permanent bounces as suppressed at contact level.
- Accept signed or authenticated Resend webhook events according to the current provider contract.
- Deduplicate webhook events by provider event ID.

The MVP may use the existing scheduled job runner and a Postgres-backed pending
recipient table. A separate queue service is not required for the initial
volume target of up to 1,000 recipients per campaign.

## Security and Compliance

- All queries filter by `organization_id`.
- Only administrators can create, edit, import, schedule, cancel, or send campaigns.
- Campaigns always include a functional unsubscribe link.
- Contact status is checked again immediately before send, not only at snapshot time.
- Public unsubscribe tokens are opaque, scoped, revocable, and do not expose contact IDs.
- HTML content is escaped and sanitized before provider submission.
- Remote images and links are restricted to approved HTTPS values.
- Provider secrets never reach client components or serialized page props.
- Audit records capture campaign creation, schedule, cancellation, send, and import actions.

## Testing Strategy

### Unit tests

- Email normalization and organization-scoped uniqueness.
- Contact upsert and unsubscribe/suppression transitions.
- Segment definition validation and deterministic filtering.
- Block document validation and HTML generation.
- Personalization rendering with missing optional values.
- Recipient snapshot exclusion rules.
- Campaign state transitions.
- Retry classification for transient and permanent provider failures.

### Integration tests

- Registration consent synchronizes one contact and one event membership.
- The same email across multiple events remains one contact.
- An unsubscribed contact is excluded even when a segment includes the event.
- Snapshot rows remain unchanged after contact updates.
- Duplicate campaign recipient insertion is rejected or ignored safely.
- Resend message IDs and failures update recipient state.
- Duplicate provider webhooks do not change metrics twice.
- Organization A cannot read or send organization B campaigns or contacts.

### UI tests

- Campaign list states and empty state.
- Wizard navigation and validation.
- Block insertion, selection, editing, deletion, and preview.
- Audience counts and suppressed-contact warnings.
- Schedule/send disabled and pending states.
- Keyboard focus, responsive layout, and mobile overflow.

## Rollout Phases

### Phase 1: MVP

Implement contacts from event registrations, event memberships, basic segments,
block builder, campaigns, snapshots, immediate/scheduled delivery, Resend
webhooks, unsubscribe, and delivery metrics.

### Phase 2: Expansion

Add CSV import, authenticated API ingestion, reusable templates, HTML editing,
open/click tracking, and richer segment filters.

### Phase 3: Automation

Add event-triggered journeys, delays, conditions, scoring, content variants,
and reusable automation templates.

## Non-Goals

- Replacing Resend with Postfix, Dovecot, Rspamd, or a self-hosted mail server.
- Copying or embedding BillionMail or Mautic source code.
- Turning the existing QR/link campaign module into an email campaign module.
- Building a general-purpose CRM before the Email Marketing MVP is validated.
- Supporting arbitrary SQL filters, arbitrary HTML execution, or unaudited bulk imports.

## Open Decisions Deferred to Implementation Planning

- Exact Resend webhook authentication and event mapping against the pinned provider documentation.
- The scheduled job trigger and deployment-specific execution mechanism.
- Whether event membership uses a direct attendee reference or a validated external identifier pair.
- The exact organization timezone source and default.
- The final unsubscribe URL shape and public route placement.
