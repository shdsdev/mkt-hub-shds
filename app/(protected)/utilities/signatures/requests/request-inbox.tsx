"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { ExternalRequestInboxRow } from "@/modules/signatures";
import { decideExternalRequestLineAction, generateExternalRequestLineAction } from "./actions";

export function RequestInbox({ rows }: { rows: ExternalRequestInboxRow[] }) {
  const [pending, startTransition] = useTransition();
  return <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-8">
    <header>
      <p className="text-sm text-muted-foreground">Utilidades / Generador de firmas</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold">Solicitudes externas</h1>
      <p className="mt-2 text-sm text-muted-foreground">Revisa por colaborador y empresa antes de actualizar datos o generar archivos.</p>
    </header>
    <section className="grid gap-3">
      {rows.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No hay solicitudes pendientes.</p> : rows.map(row => <article key={row.lineId} className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="font-semibold">{row.fullName}</h2><p className="text-sm text-muted-foreground">{row.companyName} · {row.email}</p><p className="mt-1 text-sm">Cargo propuesto: {row.position}</p></div>
          <span className="rounded-full border border-border px-2.5 py-1 text-xs">{row.lineStatus}</span>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Solicitante: {row.requesterEmail} · Productos: {row.products.join(" y ")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={pending} onClick={() => startTransition(() => { void decideExternalRequestLineAction(row.lineId, "approve"); })}>Aprobar</Button>
          <Button type="button" size="sm" variant="secondary" disabled={pending || row.lineStatus !== "approved"} onClick={() => startTransition(() => { void generateExternalRequestLineAction(row.lineId); })}>Generar</Button>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => startTransition(() => { void decideExternalRequestLineAction(row.lineId, "request_correction", "Revisa los datos capturados."); })}>Solicitar corrección</Button>
          <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={() => startTransition(() => { void decideExternalRequestLineAction(row.lineId, "reject"); })}>Rechazar</Button>
        </div>
      </article>)}
    </section>
  </main>;
}
