import * as webpush from "web-push";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { env } from "@/lib/env";
import { browserPushSubscriptions } from "./db";

export type BrowserPushPayload = {
  title: string;
  body: string;
  href: string;
};

export type BrowserPushSubscriptionInput = {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string | null;
};

export function buildBrowserPushPayload(payload: BrowserPushPayload): BrowserPushPayload {
  return {
    title: payload.title,
    body: payload.body,
    href: payload.href,
  };
}

export function getBrowserPushPublicKey(): string {
  return env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
}

export async function saveBrowserPushSubscription(input: {
  organizationId: string;
  userId: string;
  subscription: BrowserPushSubscriptionInput;
}): Promise<void> {
  await db.insert(browserPushSubscriptions).values({
    organizationId: input.organizationId,
    userId: input.userId,
    endpoint: input.subscription.endpoint,
    p256dh: input.subscription.keys.p256dh,
    auth: input.subscription.keys.auth,
    userAgent: input.subscription.userAgent ?? null,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: browserPushSubscriptions.endpoint,
    set: {
      organizationId: input.organizationId,
      userId: input.userId,
      p256dh: input.subscription.keys.p256dh,
      auth: input.subscription.keys.auth,
      userAgent: input.subscription.userAgent ?? null,
      updatedAt: new Date(),
    },
  });
}

export async function removeBrowserPushSubscription(input: { userId: string; endpoint: string }): Promise<void> {
  await db.delete(browserPushSubscriptions).where(and(
    eq(browserPushSubscriptions.userId, input.userId),
    eq(browserPushSubscriptions.endpoint, input.endpoint),
  ));
}

export async function sendBrowserPushNotifications(input: {
  recipientUserIds: string[];
  payload: BrowserPushPayload;
}): Promise<void> {
  if (
    input.recipientUserIds.length === 0
    || !env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    || !env.VAPID_PRIVATE_KEY
  ) return;

  webpush.setVapidDetails(
    env.VAPID_SUBJECT || `mailto:notifications@${new URL(env.NEXT_PUBLIC_APP_ORIGIN).hostname}`,
    env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    env.VAPID_PRIVATE_KEY,
  );

  const subscriptions = await db.select().from(browserPushSubscriptions).where(
    inArray(browserPushSubscriptions.userId, input.recipientUserIds),
  );
  const payload = JSON.stringify(buildBrowserPushPayload(input.payload));
  await Promise.allSettled(subscriptions.map(async (subscription) => {
    try {
      await webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, payload, { TTL: 60, urgency: "high" });
    } catch (error) {
      const statusCode = typeof error === "object" && error && "statusCode" in error
        ? Number(error.statusCode)
        : undefined;
      if (statusCode === 404 || statusCode === 410) {
        await db.delete(browserPushSubscriptions).where(eq(browserPushSubscriptions.id, subscription.id));
      }
    }
  }));
}
