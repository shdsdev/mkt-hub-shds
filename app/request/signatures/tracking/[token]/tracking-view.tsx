"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readExternalTrackingByTokenAction, submitExternalCorrectionByTokenAction } from "../../actions";

const statusLabels: Record<string, string> = {
  pending: "Pendiente de revisión",
  correction_required: "Corrección requerida",
  approved: "Aprobada",
  rejected: "Rechazada",
  generating: "Generando",
  generated: "Generada",
  failed: "Fallida",
};

type TrackingLine = {
  id: string;
  fullName: string;
  companyName: string;
  products: string[];
  status: string;
  correctionNote?: string | null;
  editable?: { email: string; position: string };
};

export function ExternalTrackingView({ token }: { token: string }) {
  const [view, setView] = useState<{ status: string; lines: TrackingLine[] }>();
  const [corrections, setCorrections] = useState<Record<string, { email: string; position: string }>>({});
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    void readExternalTrackingByTokenAction(token).then(result => {
      if (!active) return;
      if (result.ok) setView(result.view);
      else setMessage(result.error);
    });
    return () => { active = false; };
  }, [token]);

  if (!view && !message) {
    return <section className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">Cargando el estado de tu solicitud…</section>;
  }

  return <section className="rounded-2xl border border-border bg-card p-5">
    {message ? <p className="text-sm text-destructive" role="alert">{message}</p> : null}
    {view ? <div className="grid gap-3" aria-live="polite">
      <div className="rounded-xl border border-border bg-background/40 p-4">
        <p className="text-sm text-muted-foreground">Estado general</p>
        <p className="mt-1 font-semibold">{statusLabels[view.status] ?? view.status}</p>
      </div>
      {view.lines.map(line => <article key={line.id} className="rounded-xl border border-border p-4">
        <div className="flex flex-wrap justify-between gap-2"><h2 className="font-medium">{line.fullName}</h2><span className="text-sm text-muted-foreground">{line.companyName}</span></div>
        <p className="mt-2 text-sm">Productos: {line.products.map(product => product === "signature" ? "Firma" : "Perfil").join(" y ")}</p>
        <p className="mt-1 text-sm text-muted-foreground">Estado: {statusLabels[line.status] ?? line.status}</p>
        {line.correctionNote ? <p className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300"><strong>Indicaciones:</strong> {line.correctionNote}</p> : null}
        {line.status === "correction_required" && line.editable ? <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium">Correo empresarial
            <Input type="email" value={corrections[line.id]?.email ?? line.editable.email} onChange={event => setCorrections(current => ({ ...current, [line.id]: { email: event.target.value, position: current[line.id]?.position ?? line.editable!.position } }))} />
          </label>
          <label className="grid gap-2 text-sm font-medium">Cargo
            <Input value={corrections[line.id]?.position ?? line.editable.position} onChange={event => setCorrections(current => ({ ...current, [line.id]: { email: current[line.id]?.email ?? line.editable!.email, position: event.target.value } }))} />
          </label>
          <Button type="button" size="sm" className="sm:col-span-2" disabled={pending} onClick={() => startTransition(async () => {
            const result = await submitExternalCorrectionByTokenAction(token, line.id, corrections[line.id] ?? line.editable!);
            setMessage(result.ok ? "Corrección enviada para revisión." : result.error);
            if (result.ok) {
              const current = await readExternalTrackingByTokenAction(token);
              if (current.ok) setView(current.view);
            }
          })}>{pending ? "Enviando…" : "Enviar corrección"}</Button>
        </div> : null}
      </article>)}
    </div> : null}
  </section>;
}
