# Automatic Signature Delivery Through Resend

## Goal

Make the signature generator's automatic delivery mode send one email containing all generated files for a company line, using the existing Resend/Mailpit transport.

## Context

The generation worker currently renders each requested product independently and stores each resulting PNG as a private Storage artifact. The current automatic delivery implementation is `createLocalDelivery`, which only returns a synthetic `local-*` provider ID and does not send an email.

The notification module already exposes a server-side email transport:

- Production uses Resend.
- Local development can use Mailpit through `EMAIL_TRANSPORT=mailpit`.
- The transport supports HTML and base64 attachments.

## Approved Behavior

- Automatic delivery sends one email per external request company line.
- The email contains every generated artifact for that line:
  - one attachment for Firma when requested;
  - one attachment for Perfil when requested.
- Manual delivery behavior remains unchanged and sends no email automatically.
- The settings label changes from `Automática local` to `Automática por correo`.
- The email is sent only after every generation item in the job is completed successfully.
- A failed generation sends no email.
- A delivery failure does not undo generated artifacts.

## Delivery Flow

1. The generation job is created with the selected delivery mode.
2. The worker renders and stores every artifact as it does today.
3. When the last item completes, the worker identifies the corresponding external request line and its recipient email.
4. For automatic delivery, the server downloads all generated artifacts through the organization-scoped private asset service.
5. The server builds one Spanish email with the generated files as attachments.
6. The server sends through the existing `sendEmail` transport:
   - Resend in production;
   - Mailpit in local development.
7. The delivery result is recorded with an idempotent claim keyed to the generated job/line.

## Email Content

Subject:

```text
Tus archivos de firma están listos
```

Body:

- Address the collaborator by name when available.
- Explain that the requested files were generated.
- List the included products.
- Do not include private Storage URLs.
- Keep the content valid for HTML email clients.

Attachments:

- Use the existing generated filenames.
- Encode artifact bytes as base64 for the existing Resend transport.
- Preserve `image/png` content type.

## Idempotency and Failure Handling

- A successful automatic delivery must not send a second email if the worker retries or the job is reprocessed.
- Use the existing notification claim/log mechanism or an equivalent organization-scoped record with a stable subject type/id and notification type.
- The idempotency key must identify the completed generation job and delivery purpose.
- If Resend/Mailpit fails:
  - keep the generation and artifacts completed;
  - record the provider error;
  - expose a delivery failure state for the administrator;
  - allow a delivery-only retry without regenerating artifacts.
- A retry with the same successful provider request must be safe according to Resend's idempotency behavior.

## Data and Boundary Rules

- Read recipients, job ownership, artifacts, and organization IDs from server-side database records.
- Do not trust client-provided recipient addresses or artifact IDs.
- Download artifacts only through the organization-scoped private asset service.
- Keep Resend credentials server-only.
- Do not add a client-side Resend dependency.

## UI Behavior

- Rename the setting label to `Automática por correo`.
- Keep the existing validation that automatic delivery only supports email.
- Display the generated state separately from delivery state:
  - generated and delivered;
  - generated with delivery failure.
- Manual mode remains available and does not trigger automatic delivery.

## Testing

Add or update tests for:

- One requested product produces one attachment.
- Firma + Perfil produce one email with two attachments.
- Manual delivery does not call the email transport.
- A failed generation does not send an email.
- A repeated worker execution does not send duplicate email.
- A provider failure preserves completed artifacts and records delivery failure.
- The email recipient is taken from the organization-scoped external request line.
- The settings label and automatic-email validation remain correct.
- Existing Resend and Mailpit transport tests continue to pass.

## Scope

Included:

- Production automatic email delivery through the existing transport.
- Local Mailpit compatibility.
- One email with all artifacts for a line.
- Idempotency and delivery failure state.
- Settings label and focused regression tests.

Not included:

- Replacing the existing Resend transport.
- Adding a new email SDK.
- Changing manual download behavior.
- Sending emails per individual artifact.
- Public Storage URLs or exposing private artifacts to the browser.
