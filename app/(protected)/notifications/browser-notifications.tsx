"use client";

import { useState } from "react";
import { BellRing } from "lucide-react";
import { saveBrowserPushSubscriptionAction } from "./actions";

function decodeBase64Url(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0)).buffer;
}

export function BrowserNotifications({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<"idle" | "loading" | "enabled" | "denied" | "unsupported" | "not-configured" | "subscription-error" | "save-error">("idle");
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  async function enableNotifications() {
    if (!publicKey) {
      setState("not-configured");
      return;
    }
    if (!window.isSecureContext || !("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setState("unsupported");
      return;
    }

    setState("loading");
    setErrorDetail(null);
    let permission: NotificationPermission;
    try {
      permission = await Notification.requestPermission();
    } catch {
      setState("denied");
      return;
    }
    if (permission !== "granted") {
      setState("denied");
      return;
    }

    try {
      await navigator.serviceWorker.register("/push-sw.js");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeBase64Url(publicKey),
      });

      const result = await saveBrowserPushSubscriptionAction(subscription.toJSON());
      setState(result.ok ? "enabled" : "save-error");
    } catch (error) {
      setState("subscription-error");
      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      console.error("[browser-push] Subscription failed", error);
      setErrorDetail(detail);
    }
  }

  if (state === "enabled") {
    return <p className="text-sm text-muted-foreground">Las notificaciones del navegador están activadas.</p>;
  }

  const message = state === "denied"
    ? "El navegador bloqueó las notificaciones. Podés habilitarlas desde la configuración del sitio."
    : state === "not-configured"
      ? "Falta configurar la clave VAPID del servidor. Brave sí admite estas notificaciones."
    : state === "unsupported"
      ? "Se necesita un navegador compatible y una conexión HTTPS (localhost también es válido)."
      : state === "subscription-error"
        ? "Brave no pudo crear la suscripción Push. Restablecé los permisos de localhost y probá nuevamente."
        : state === "save-error"
          ? "La suscripción se creó, pero el servidor no pudo guardarla. Revisá la consola del servidor."
        : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/50 p-4">
      <div>
        <p className="font-medium">Avisos de solicitudes de firma</p>
        <p className="text-sm text-muted-foreground">
          Recibí un aviso aunque no estés mirando esta página.
        </p>
        {message ? <p className="mt-1 text-sm text-destructive">{message}</p> : null}
        {errorDetail ? <p className="mt-1 break-words text-xs text-muted-foreground">{errorDetail}</p> : null}
      </div>
      <button
        type="button"
        onClick={enableNotifications}
        disabled={state === "loading" || state === "unsupported" || state === "denied" || state === "not-configured"}
        className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
      >
        <BellRing className="size-4" aria-hidden="true" />
        {state === "loading" ? "Activando..." : "Activar notificaciones"}
      </button>
    </div>
  );
}
