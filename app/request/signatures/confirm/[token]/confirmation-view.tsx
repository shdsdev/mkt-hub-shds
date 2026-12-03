"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { ExternalRequestConfirmationStatus } from "@/modules/signatures";
import { confirmExternalRequestAction } from "../../actions";

export function ExternalRequestConfirmationView({
  token,
  status,
}: {
  token: string;
  status: ExternalRequestConfirmationStatus;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; trackingToken?: string; error?: string }>();

  function confirm() {
    startTransition(async () => {
      setResult(await confirmExternalRequestAction(token));
    });
  }

  if (result?.ok && result.trackingToken) {
    return <section className="rounded-2xl border border-border bg-card p-6">
      <h2 className="text-xl font-semibold">Solicitud enviada</h2>
      <p className="mt-2 text-sm text-muted-foreground">El equipo interno ya puede revisarla.</p>
      <a className="mt-4 inline-flex text-sm font-medium text-primary underline" href={`/request/signatures/tracking/${result.trackingToken}`}>Abrir seguimiento</a>
    </section>;
  }

  if (status === "confirmed") {
    return <section className="rounded-2xl border border-border bg-card p-6">
      <h2 className="text-xl font-semibold">Solicitud ya confirmada</h2>
      <p className="mt-2 text-sm text-muted-foreground">Este enlace ya fue utilizado y la solicitud ya fue enviada al equipo interno.</p>
    </section>;
  }

  if (status !== "pending") {
    return <section className="rounded-2xl border border-border bg-card p-6">
      <h2 className="text-xl font-semibold">Enlace no disponible</h2>
      <p className="mt-2 text-sm text-muted-foreground">Este enlace ya expiró o no es válido. Solicita un nuevo enlace si necesitas enviar otra solicitud.</p>
    </section>;
  }

  return <section className="rounded-2xl border border-border bg-card p-6">
    <p className="text-sm text-muted-foreground">Al confirmar, los datos capturados se enviarán para revisión.</p>
    <Button type="button" className="mt-5" disabled={pending} onClick={confirm}>{pending ? "Confirmando…" : "Confirmar y enviar solicitud"}</Button>
    {result?.error ? <p className="mt-3 text-sm text-destructive" role="alert">{result.error}</p> : null}
  </section>;
}
