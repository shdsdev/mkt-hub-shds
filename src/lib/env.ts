// Single place that reads process.env — fails fast with a named error instead of a cryptic
// driver crash when a required variable is missing.
function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function positiveInteger(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export const env = {
  get DATABASE_URL() {
    return required("DATABASE_URL");
  },
  get NEXT_PUBLIC_SUPABASE_URL() {
    return required("NEXT_PUBLIC_SUPABASE_URL");
  },
  get NEXT_PUBLIC_SUPABASE_ANON_KEY() {
    return required("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  },
  get SUPABASE_SERVICE_ROLE_KEY() {
    return required("SUPABASE_SERVICE_ROLE_KEY");
  },
  get SIGNATURES_STORAGE_BUCKET() {
    return process.env.SIGNATURES_STORAGE_BUCKET?.trim() || "signatures-private";
  },
  // Shared secret the external cron-job.org webhook presents as `Authorization: Bearer <value>`
  // against `app/api/jobs/event-reminders/route.ts` (design.md "Reminder trigger"). Read only
  // through this getter — never raw `process.env` — so a missing secret fails fast with a named
  // error instead of silently accepting every request (unlike the out-of-scope `jobs/rollup`
  // route this module explicitly does not imitate on that point).
  get EVENTS_REMINDER_JOB_SECRET() {
    return required("EVENTS_REMINDER_JOB_SECRET");
  },
  get MARKETING_HUB_SERVER_TOKEN() {
    return required("MARKETING_HUB_SERVER_TOKEN");
  },
  get HCS_PAIRING_EXPIRY_MINUTES() {
    return positiveInteger("HCS_PAIRING_EXPIRY_MINUTES", 15);
  },
  get HCS_CONNECTION_EXPIRY_DAYS() {
    return positiveInteger("HCS_CONNECTION_EXPIRY_DAYS", 90);
  },
  get RESEND_API_KEY() {
    return required("RESEND_API_KEY");
  },
  get RESEND_FROM() {
    return required("RESEND_FROM");
  },
  get RESEND_MARKETING_FROM() {
    return process.env.RESEND_MARKETING_FROM ?? this.RESEND_FROM;
  },
  get RESEND_MARKETING_REPLY_TO() {
    return process.env.RESEND_MARKETING_REPLY_TO ?? "";
  },
  get RESEND_WEBHOOK_SECRET() {
    return process.env.RESEND_WEBHOOK_SECRET ?? "";
  },
  get EMAIL_TRANSPORT() {
    return process.env.EMAIL_TRANSPORT === "mailpit" ? "mailpit" as const : "resend" as const;
  },
  get MAILPIT_URL() {
    return process.env.MAILPIT_URL ?? "http://localhost:8025";
  },
  get MAILPIT_FROM() {
    return process.env.MAILPIT_FROM ?? "no-reply@example.test";
  },
  get TELEGRAM_BOT_TOKEN() {
    return required("TELEGRAM_BOT_TOKEN");
  },
  get NEXT_PUBLIC_APP_ORIGIN() {
    return required("NEXT_PUBLIC_APP_ORIGIN");
  },
  get NEXT_PUBLIC_VAPID_PUBLIC_KEY() {
    return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  },
  get VAPID_PRIVATE_KEY() {
    return process.env.VAPID_PRIVATE_KEY ?? "";
  },
  get VAPID_SUBJECT() {
    return process.env.VAPID_SUBJECT ?? "";
  },
  get NEXT_PUBLIC_GA_MEASUREMENT_ID() {
    return process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "";
  },
  get ANALYTICS_CONSENT_SECRET() {
    return process.env.ANALYTICS_CONSENT_SECRET ?? "";
  },
  get GA4_PROPERTY_ID() {
    return process.env.GA4_PROPERTY_ID ?? "";
  },
  get GA4_API_SECRET() {
    return process.env.GA4_API_SECRET ?? "";
  },
  get GA4_SERVICE_ACCOUNT_EMAIL() {
    return process.env.GA4_SERVICE_ACCOUNT_EMAIL ?? "";
  },
  get GA4_SERVICE_ACCOUNT_PRIVATE_KEY() {
    return process.env.GA4_SERVICE_ACCOUNT_PRIVATE_KEY ?? "";
  },
  get GA4_JOB_SECRET() {
    return process.env.GA4_JOB_SECRET ?? "";
  },
  get SENTRY_DSN() {
    return process.env.SENTRY_DSN ?? "";
  },
  get NEXT_PUBLIC_SENTRY_DSN() {
    return process.env.NEXT_PUBLIC_SENTRY_DSN ?? "";
  },
  get SENTRY_ALERTS_CLIENT_SECRET() {
    return process.env.SENTRY_ALERTS_CLIENT_SECRET ?? "";
  },
};
