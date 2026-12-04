"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import type { ExternalRequestInboxRow } from "@/modules/signatures";
import { SignatureSectionNav } from "../signature-section-nav";
import { advanceExternalRequestGenerationAction, decideExternalRequestLineAction, generateExternalRequestLineAction, readExternalRequestInboxAction, retrySignatureDeliveryAction } from "./actions";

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

const readinessLabels: Record<string, string> = {
  signature_template: "Falta publicar la plantilla de Firma.",
  profile_template: "Falta publicar la plantilla de Perfil.",
  background_asset: "Falta configurar el fondo de la plantilla.",
  font_asset: "Falta configurar la fuente de la plantilla.",
};

const deliveryStatusLabels: Record<string, string> = {
  pending: "Envío pendiente",
  processing: "Enviando correo",
  submitted: "Correo enviado",
  delivered: "Correo entregado",
  failed: "Envío fallido",
  held: "Envío en espera",
  cancelled: "Envío cancelado",
};

function getLineStatusLabel(status: string) {
  return lineStatusLabels[status] ?? status;
}

function getDeliveryLabel(row: ExternalRequestInboxRow) {
  if (row.deliveryMode !== "automatic") return null;
  return deliveryStatusLabels[row.deliveryStatus ?? ""] ?? "Entrega automática pendiente";
}

function getProductLabel(product: string) {
  return productLabels[product] ?? product;
}

function getReadinessMessage(row: ExternalRequestInboxRow) {
  if (row.readiness.ready) return null;
  return `No se puede aprobar: ${row.readiness.missing.map(reason => readinessLabels[reason] ?? reason).join(" ")}`;
}

function getLineStatusClass(status: string) {
  if (status === "approved") return "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  if (status === "rejected" || status === "failed") return "border-destructive/40 bg-destructive/15 text-destructive";
  if (status === "correction_required") return "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300";
  if (status === "generating" || status === "generated") return "border-primary/40 bg-primary/15 text-primary";
  return "border-border bg-background/40 text-muted-foreground";
}

function groupRowsByRequest(rows: ExternalRequestInboxRow[]): ExternalRequestInboxRow[][] {
  const groups = new Map<string, ExternalRequestInboxRow[]>();
  for (const row of rows) {
    const group = groups.get(row.requestId) ?? [];
    group.push(row);
    groups.set(row.requestId, group);
  }
  return [...groups.values()];
}

export function RequestInbox({ rows }: { rows: ExternalRequestInboxRow[] }) {
  const router = useRouter();
  const [visibleRows, setVisibleRows] = useState(rows);
  const [pending, startTransition] = useTransition();
  const [pendingLineId, setPendingLineId] = useState<string>();
  const [feedback, setFeedback] = useState<{ kind: "status" | "alert"; message: string }>();
  const [detailRow, setDetailRow] = useState<ExternalRequestInboxRow>();
  const [correctionRow, setCorrectionRow] = useState<ExternalRequestInboxRow>();
  const [correctionNote, setCorrectionNote] = useState("");
  const detailDialogRef = useRef<HTMLDialogElement>(null);
  const correctionDialogRef = useRef<HTMLDialogElement>(null);
  const activeGenerationsRef = useRef(new Set<string>());

  useEffect(() => {
    setVisibleRows(rows);
  }, [rows]);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;

    const supabase = createClient();
    let refreshInFlight = false;
    const refreshRows = async (message = "Nueva solicitud recibida.") => {
      if (refreshInFlight) return;
      refreshInFlight = true;
      try {
        const result = await readExternalRequestInboxAction();
        if (result.ok) {
          setVisibleRows(result.rows);
          setFeedback({ kind: "status", message });
        }
      } finally {
        refreshInFlight = false;
      }
    };
    const handleRequestEvent = (payload: { table?: string; new?: { status?: string } }) => {
      const status = payload.new?.status;
      if (payload.table === "signature_external_request_lines") {
        if (!["generating", "generated", "failed"].includes(status ?? "")) return;
        void refreshRows(status === "generated"
          ? "Archivo generado correctamente."
          : status === "failed"
            ? "La generación terminó con errores. Revisa el detalle."
            : "La generación fue aceptada y está procesándose.");
        return;
      }
      if (status !== "submitted") return;
      void refreshRows("Nueva solicitud recibida.");
    };
    const channel = supabase.channel("signature-external-requests")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "signature_external_requests" }, handleRequestEvent)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "signature_external_requests" }, handleRequestEvent)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "signature_external_request_lines" }, handleRequestEvent);
    channel.subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    if (detailRow && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } else if (!detailRow && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [detailRow]);

  useEffect(() => {
    const dialog = correctionDialogRef.current;
    if (!dialog) return;
    if (correctionRow && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } else if (!correctionRow && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [correctionRow]);

  function decide(lineId: string, action: "approve" | "reject" | "request_correction", message: string, note?: string) {
    setFeedback({ kind: "status", message: "Actualizando la solicitud…" });
    startTransition(async () => {
      const result = action === "request_correction"
        ? await decideExternalRequestLineAction(lineId, action, note)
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
      setDetailRow(undefined);
      setCorrectionRow(undefined);
      setCorrectionNote("");
      router.refresh();
    });
  }

  function generate(lineId: string) {
    setPendingLineId(lineId);
    setFeedback({ kind: "status", message: "Iniciando la generación…" });
    startTransition(async () => {
      try {
        const result = await generateExternalRequestLineAction(lineId);
        if (!result.ok) {
          setFeedback({ kind: "alert", message: result.error });
          return;
        }
        setFeedback({ kind: "status", message: "Generación aceptada. El archivo se está procesando." });
        setVisibleRows(current => current.map(row => row.lineId === lineId ? { ...row, lineStatus: "generating" } : row));
        void advanceGeneration(result.jobId, lineId);
      } finally {
        setPendingLineId(current => current === lineId ? undefined : current);
      }
    });
  }

  function retryDelivery(row: ExternalRequestInboxRow) {
    if (!row.generationJobId) return;
    setPendingLineId(row.lineId);
    setFeedback({ kind: "status", message: "Reintentando el envío del correo…" });
    startTransition(async () => {
      const result = await retrySignatureDeliveryAction(row.generationJobId!);
      if (!result.ok) {
        setFeedback({ kind: "alert", message: result.error });
      } else if (result.status === "submitted") {
        setVisibleRows(current => current.map(item => item.lineId === row.lineId ? { ...item, deliveryStatus: "submitted" } : item));
        setFeedback({ kind: "status", message: "Correo aceptado por el proveedor." });
      } else if (result.status === "failed") {
        setVisibleRows(current => current.map(item => item.lineId === row.lineId ? { ...item, deliveryStatus: "failed" } : item));
        setFeedback({ kind: "alert", message: "No se pudo enviar el correo. Revisa la configuración de entrega." });
      } else {
        setFeedback({ kind: "status", message: "No había un envío pendiente por reintentar." });
      }
      setPendingLineId(current => current === row.lineId ? undefined : current);
    });
  }

  async function advanceGeneration(jobId: string, lineId: string) {
    if (activeGenerationsRef.current.has(jobId)) return;
    activeGenerationsRef.current.add(jobId);
    try {
      for (;;) {
        const result = await advanceExternalRequestGenerationAction(jobId);
        if (!result.ok) {
          setVisibleRows(current => current.map(row => row.lineId === lineId ? { ...row, lineStatus: "failed" } : row));
          setFeedback({ kind: "alert", message: result.error });
          return;
        }
        if (!result.data.done) {
          await new Promise(resolve => window.setTimeout(resolve, 350));
          continue;
        }
        const failed = result.data.failed > 0;
        setVisibleRows(current => current.map(row => row.lineId === lineId ? { ...row, lineStatus: failed ? "failed" : "generated" } : row));
        setFeedback({
          kind: failed ? "alert" : "status",
          message: failed ? "La generación terminó con errores. Revisa el detalle." : "Archivo generado correctamente.",
        });
        return;
      }
    } finally {
      activeGenerationsRef.current.delete(jobId);
    }
  }

  useEffect(() => {
    for (const row of visibleRows) {
      if (row.lineStatus === "generating" && row.generationJobId) {
        void advanceGeneration(row.generationJobId, row.lineId);
      }
    }
  }, [visibleRows]);

  function handleCardClick(event: MouseEvent<HTMLElement>, row: ExternalRequestInboxRow) {
    if ((event.target as HTMLElement).closest("button")) return;
    setDetailRow(row);
  }

  function handleCardKeyDown(event: KeyboardEvent<HTMLElement>, row: ExternalRequestInboxRow) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    setDetailRow(row);
  }

  const activeRows = visibleRows.filter(row => row.lineStatus !== "generated");
  const archivedRows = visibleRows.filter(row => row.lineStatus === "generated");
  const activeGroups = groupRowsByRequest(activeRows);
  const archivedGroups = groupRowsByRequest(archivedRows);

  function renderLineActions(row: ExternalRequestInboxRow) {
    if (row.lineStatus === "approved" || row.lineStatus === "generating" || row.lineStatus === "generated" || row.lineStatus === "failed") {
      const deliveryLabel = getDeliveryLabel(row);
      return <>
        <Button type="button" size="sm" variant="default" className="bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400" disabled={(pending && pendingLineId === row.lineId) || row.lineStatus !== "approved"} onClick={() => generate(row.lineId)}>{pending && pendingLineId === row.lineId ? "Enviando…" : row.lineStatus === "generating" ? "Procesando…" : row.lineStatus === "generated" ? "Archivo generado" : row.lineStatus === "failed" ? "Generación fallida" : "Generar archivo"}</Button>
        {deliveryLabel ? <span className={`rounded-full border px-2 py-1 text-xs ${row.deliveryStatus === "failed" ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-border bg-background/40 text-muted-foreground"}`}>{deliveryLabel}</span> : null}
        {row.deliveryMode === "automatic" && row.deliveryStatus === "failed" && row.generationJobId ? <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => retryDelivery(row)}>{pending && pendingLineId === row.lineId ? "Reintentando…" : "Reintentar envío"}</Button> : null}
      </>;
    }
    return <>
      <Button type="button" size="sm" disabled={pending || !row.readiness.ready} onClick={() => decide(row.lineId, "approve", "La solicitud fue aprobada correctamente.")}>Aprobar</Button>
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => { setDetailRow(undefined); setCorrectionRow(row); }}>Solicitar corrección</Button>
      <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={() => decide(row.lineId, "reject", "La solicitud fue rechazada.")}>Rechazar</Button>
    </>;
  }

  return <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-8">
    <header>
      <p className="text-sm text-muted-foreground">Utilidades / Generador de firmas</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold">Solicitudes externas</h1>
      <p className="mt-2 text-sm text-muted-foreground">Revisa por colaborador y empresa antes de actualizar datos o generar archivos.</p>
      {feedback ? <p role={feedback.kind} aria-live="polite" className="mt-4 rounded-lg border border-border px-3 py-2 text-sm">{feedback.message}</p> : null}
    </header>
    <SignatureSectionNav active="requests" />
    <section data-request-section="active" aria-labelledby="active-requests-title" className="grid gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="active-requests-title" className="text-lg font-semibold">Solicitudes nuevas y en proceso <span className="text-sm font-normal text-muted-foreground">({activeGroups.length})</span></h2>
      </div>
      {activeGroups.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No hay solicitudes nuevas o en proceso.</p> : activeGroups.map(group => {
        const row = group[0]!;
        const groupApproved = group.every(item => item.lineStatus === "approved");
        return <article
        key={row.requestId}
        role="button"
        tabIndex={0}
        aria-label={`Ver detalles de ${row.fullName}`}
        onClick={event => handleCardClick(event, row)}
        onKeyDown={event => handleCardKeyDown(event, row)}
        className="cursor-pointer rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="font-semibold">{row.fullName}</h2><p className="text-sm text-muted-foreground">{group.length} empresa{group.length === 1 ? "" : "s"} · {row.email}</p><p className="mt-1 text-sm">Solicitante: {row.requesterEmail}</p></div>
          <span data-status-badge className={`rounded-full border px-2.5 py-1 text-xs ${getLineStatusClass(groupApproved ? "approved" : "pending")}`}>{groupApproved ? "Aprobadas" : "Pendientes"}</span>
        </div>
        <div className="mt-4 grid gap-3">
          {group.map(line => <div key={line.lineId} className="rounded-xl border border-border/70 bg-background/30 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">{line.companyName} · Productos: {line.products.map(getProductLabel).join(" y ")}</p>
              <span className={`rounded-full border px-2 py-1 text-xs ${getLineStatusClass(line.lineStatus)}`}>{getLineStatusLabel(line.lineStatus)}</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">Cargo propuesto: {line.position || "Sin cargo"}</p>
            {getReadinessMessage(line) ? <p role="alert" className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{getReadinessMessage(line)}</p> : null}
            <div className="mt-3 flex flex-wrap gap-2">{renderLineActions(line)}</div>
          </div>)}
        </div>
      </article>;
      })}
    </section>
    {archivedGroups.length > 0 ? <section data-request-section="archived" aria-labelledby="archived-requests-title" className="mt-8 grid gap-3">
      <div className="flex items-baseline justify-between gap-3 border-t border-border pt-6">
        <h2 id="archived-requests-title" className="text-lg font-semibold">Generadas / archivadas <span className="text-sm font-normal text-muted-foreground">({archivedGroups.length})</span></h2>
      </div>
      {archivedGroups.map(group => {
        const row = group[0]!;
        return <article
        key={row.requestId}
        role="button"
        tabIndex={0}
        aria-label={`Ver detalles de ${row.fullName}`}
        onClick={event => handleCardClick(event, row)}
        onKeyDown={event => handleCardKeyDown(event, row)}
        className="cursor-pointer rounded-2xl border border-border/80 bg-card/60 p-4 transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">{row.fullName}</h3>
            <p className="text-sm text-muted-foreground">{group.length} empresa{group.length === 1 ? "" : "s"} · {row.email}</p>
          </div>
          <span data-status-badge className={`rounded-full border px-2.5 py-1 text-xs ${getLineStatusClass(row.lineStatus)}`}>Generada</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {group.map(line => <span key={line.lineId} className="rounded-md bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">{line.companyName} · Archivo generado{getDeliveryLabel(line) ? ` · ${getDeliveryLabel(line)}` : ""}</span>)}
            {group.filter(line => line.deliveryMode === "automatic" && line.deliveryStatus === "failed" && line.generationJobId).map(line => (
              <Button key={`retry-${line.lineId}`} type="button" size="sm" variant="outline" disabled={pending} onClick={() => retryDelivery(line)}>{pending && pendingLineId === line.lineId ? "Reintentando…" : "Reintentar envío"}</Button>
            ))}
          </div>
          <p className="ml-auto rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-right text-xs font-medium text-primary">
            Solicitado por: {row.requesterEmail}
          </p>
        </div>
      </article>;
      })}
    </section> : null}
    <dialog ref={detailDialogRef} aria-labelledby="request-detail-title" onClose={() => setDetailRow(undefined)} className="m-auto max-h-[90vh] w-[min(94vw,760px)] overflow-y-auto rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/50">
      {detailRow ? <div className="p-5 md:p-7">
        <div className="flex items-start justify-between gap-4">
          <div><h2 id="request-detail-title" className="text-xl font-semibold">Detalle de la solicitud</h2><p className="mt-1 text-sm text-muted-foreground">Revisa todos los datos antes de decidir.</p></div>
          <Button type="button" variant="ghost" onClick={() => { setDetailRow(undefined); if (typeof detailDialogRef.current?.close === "function") detailDialogRef.current.close(); }} aria-label="Cerrar detalle">Cerrar</Button>
        </div>
        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Nombre</dt><dd className="font-medium">{detailRow.fullName}</dd></div>
          <div><dt className="text-muted-foreground">Empresa</dt><dd className="font-medium">{detailRow.companyName}</dd></div>
          <div><dt className="text-muted-foreground">Correo empresarial</dt><dd>{detailRow.email}</dd></div>
          <div><dt className="text-muted-foreground">Cargo</dt><dd>{detailRow.position || "Sin cargo"}</dd></div>
          <div><dt className="text-muted-foreground">Teléfono</dt><dd>{detailRow.phone || "Sin teléfono"}</dd></div>
          <div><dt className="text-muted-foreground">Extensión</dt><dd>{detailRow.extension || "Sin extensión"}</dd></div>
          <div><dt className="text-muted-foreground">Productos</dt><dd>{detailRow.products.map(getProductLabel).join(" y ")}</dd></div>
          <div><dt className="text-muted-foreground">Solicitante</dt><dd>{detailRow.requesterEmail}</dd></div>
        </dl>
        {getReadinessMessage(detailRow) ? <p role="alert" className="mt-6 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{getReadinessMessage(detailRow)}</p> : null}
        <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-5">
          {detailRow.lineStatus === "pending" || detailRow.lineStatus === "correction_required"
            ? <>
              <Button type="button" disabled={pending || !detailRow.readiness.ready} onClick={() => decide(detailRow.lineId, "approve", "La solicitud fue aprobada correctamente.")}>Aprobar</Button>
              <Button type="button" variant="outline" disabled={pending} onClick={() => { setDetailRow(undefined); setCorrectionRow(detailRow); }}>Solicitar corrección</Button>
              <Button type="button" variant="destructive" disabled={pending} onClick={() => decide(detailRow.lineId, "reject", "La solicitud fue rechazada.")}>Rechazar</Button>
            </>
            : null}
        </div>
      </div> : null}
    </dialog>
    <dialog ref={correctionDialogRef} aria-labelledby="correction-dialog-title" className="m-auto w-[min(94vw,560px)] rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/50">
      {correctionRow ? <form className="p-5 md:p-7" onSubmit={event => { event.preventDefault(); const note = correctionNote.trim(); if (!note) return; decide(correctionRow.lineId, "request_correction", "Se solicitó una corrección al solicitante.", note); }}>
        <h2 id="correction-dialog-title" className="text-xl font-semibold">Solicitar corrección</h2>
        <p className="mt-1 text-sm text-muted-foreground">Indica exactamente qué debe revisar el solicitante.</p>
        <label className="mt-5 grid gap-2 text-sm font-medium">¿Qué debe corregirse?
          <textarea aria-label="Motivo de la corrección" value={correctionNote} onChange={event => setCorrectionNote(event.target.value)} rows={4} className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" required />
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => { setCorrectionRow(undefined); if (typeof correctionDialogRef.current?.close === "function") correctionDialogRef.current.close(); }}>Cancelar</Button>
          <Button type="submit" disabled={pending || !correctionNote.trim()}>Enviar corrección</Button>
        </div>
      </form> : null}
    </dialog>
  </main>;
}
