CREATE TABLE IF NOT EXISTS "public"."browser_push_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "endpoint" text NOT NULL,
  "p256dh" text NOT NULL,
  "auth" text NOT NULL,
  "user_agent" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "browser_push_subscriptions_organization_id_organizations_id_fk"
    FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade,
  CONSTRAINT "browser_push_subscriptions_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade
);
CREATE UNIQUE INDEX IF NOT EXISTS "browser_push_subscriptions_endpoint_unique"
  ON "public"."browser_push_subscriptions" USING btree ("endpoint");
CREATE UNIQUE INDEX IF NOT EXISTS "browser_push_subscriptions_user_endpoint_unique"
  ON "public"."browser_push_subscriptions" USING btree ("user_id", "endpoint");
