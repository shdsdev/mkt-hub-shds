"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/modules/auth";
import { isActive } from "@/modules/users";
import { markUserNotificationRead } from "@/modules/notifications";
import { saveBrowserPushSubscription } from "@/modules/notifications";

export async function markNotificationReadAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user || user.profile.role === "RECEPTION" || !isActive(user.profile)) return;
  const notificationId = String(formData.get("notificationId") ?? "");
  if (!notificationId) return;

  await markUserNotificationRead({
    id: notificationId,
    userId: user.id,
    organizationId: user.profile.organizationId,
  });
  revalidatePath("/notifications");
}

export async function saveBrowserPushSubscriptionAction(
  subscription: {
    endpoint?: string;
    keys?: Record<string, string>;
    userAgent?: string | null;
  } | null,
): Promise<{ ok: true } | { ok: false; reason: "unauthorized" | "invalid_subscription" | "database_error" }> {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "ADMIN" || !isActive(user.profile)) return { ok: false, reason: "unauthorized" };
  if (
    !subscription?.endpoint
    || !subscription.keys?.p256dh
    || !subscription.keys.auth
  ) return { ok: false, reason: "invalid_subscription" };

  try {
    await saveBrowserPushSubscription({
      organizationId: user.profile.organizationId,
      userId: user.id,
      subscription: {
        endpoint: subscription.endpoint,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        },
        userAgent: subscription.userAgent ?? null,
      },
    });
    return { ok: true };
  } catch (error) {
    console.error("[browser-push] Could not save subscription", error);
    return { ok: false, reason: "database_error" };
  }
}
