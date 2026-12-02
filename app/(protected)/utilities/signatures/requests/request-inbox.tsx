"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { ExternalRequestInboxRow } from "@/modules/signatures";
import { SignatureSectionNav } from "../signature-section-nav";
import { decideExternalRequestLineAction, generateExternalRequestLineAction } from "./actions";

const lineStatusLabels: Record<string, string> = {
  pending: "Pendiente",
  approved: "Aprobada",
  rejected: "Rechazada",
  correction_required: "Corrección solicitada",
  generating: "Generando",
  generated: "Generada",
  failed: "Fallida",
};

const productLabels: Record<string, string> = {
  signature: "Firma",
  profile: "Perfil",
};

function getLineStatusLabel(status: string) {
  return lineStatusLabels[status] ?? status;
}

function getProductLabel(product: string) {
  return productLabels[product] ?? product;
}

function getLineStatusClass(status: string) {
  if (status === "approved") return "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  if (status === "rejected" || status === "failed") return "border-destructive/40 bg-destructive/15 text-destructive";
  if (status === "correction_required") return "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300";
  if (status === "generating" || status === "generated") return "border-primary/40 bg-primary/15 text-primary";
  return "border-border bg-background/40 text-muted-foreground";
}

export function RequestInbox({ rows }: { rows: ExternalRequestInboxRow[] }) {
  const router = useRouter();
  const [visibleRows, setVisibleRows] = useState(rows);
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ kind: "status" | "alert"; message: string }>();

  useEffect(() => {
    setVisibleRows(rows);
  }, [rows]);

  function decide(lineId: string, action: "approve" | "reject" | "request_correction", message: string) {
    setFeedback({ kind: "status", message: "Actualizando la solicitud…" });
    startTransition(async () => {
      const result = action === "request_correction"
        ? await decideExternalRequestLineAction(lineId, action, "Revisa los datos capturados.")
        : await decideExternalRequestLineAction(lineId, action);
      if (!result.ok) {
        setFeedback({ kind: "alert", message: result.error });
        return;
      }
      if (action === "approve" || action === "reject" || action === "request_correction") {
        const nextStatus = action === "approve" ? "approved" : action === "reject" ? "rejected" : "correction_required";
        setVisibleRows(current => current.map(row => row.lineId === lineId ? { ...row, lineStatus: nextStatus } : row));
      }
      setFeedback({ kind: "status", message });
      router.refresh();
    });
  }

  function generate(lineId: string) {
    setFeedback({ kind: "status", message: "Iniciando la generación…" });
    startTransition(async () => {
      const result = await generateExternalRequestLineAction(lineId);
      if (!result.ok) {
        setFeedback({ kind: "alert", message: result.error });
        return;
      }
      setFeedback({ kind: "status", message: "La generación fue iniciada correctamente." });
      setVisibleRows(current => current.map(row => row.lineId === lineId ? { ...row, lineStatus: "generating" } : row));
      router.refresh();
    });
  }

  return <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-8">
    <header>
      <p className="text-sm text-muted-foreground">Utilidades / Generador de firmas</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold">Solicitudes externas</h1>
      <p className="mt-2 text-sm text-muted-foreground">Revisa por colaborador y empresa antes de actualizar datos o generar archivos.</p>
      {feedback ? <p role={feedback.kind} aria-live="polite" className="mt-4 rounded-lg border border-border px-3 py-2 text-sm">{feedback.message}</p> : null}
    </header>
    <SignatureSectionNav active="requests" />
    <section className="grid gap-3">
      {visibleRows.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No hay solicitudes pendientes.</p> : visibleRows.map(row => <article key={row.lineId} className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="font-semibold">{row.fullName}</h2><p className="text-sm text-muted-foreground">{row.companyName} · {row.email}</p><p className="mt-1 text-sm">Cargo propuesto: {row.position}</p></div>
          <span data-status-badge className={`rounded-full border px-2.5 py-1 text-xs ${getLineStatusClass(row.lineStatus)}`}>{getLineStatusLabel(row.lineStatus)}</span>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Solicitante: {row.requesterEmail} · Productos: {row.products.map(getProductLabel).join(" y ")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {row.lineStatus === "approved" || row.lineStatus === "generating" || row.lineStatus === "generated"
            ? <Button type="button" size="sm" variant="default" className="bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400" disabled={pending || row.lineStatus !== "approved"} onClick={() => generate(row.lineId)}>{pending ? "Generando…" : "Generar archivo"}</Button>
            : <>
              <Button type="button" size="sm" disabled={pending} onClick={() => decide(row.lineId, "approve", "La solicitud fue aprobada correctamente.")}>Aprobar</Button>
              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => decide(row.lineId, "request_correction", "Se solicitó una corrección al solicitante.")}>Solicitar corrección</Button>
              <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={() => decide(row.lineId, "reject", "La solicitud fue rechazada.")}>Rechazar</Button>
            </>}
        </div>
      </article>)}
    </section>
  </main>;
}
