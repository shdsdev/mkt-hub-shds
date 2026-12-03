"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GenerationRequest } from "@/modules/signatures";
import type { GenerationProgress } from "@/modules/signatures/client";
import { advanceGenerationAction, enqueueGenerationAction } from "../generation-actions";

const waitLimitMs = 120_000;

export function GenerationProgressDialog({ open, request, onClose }: {
  open: boolean;
  request: GenerationRequest;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const creation = useRef<ReturnType<typeof enqueueGenerationAction> | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let stopped = false;
    let wake: (() => void) | undefined;
    let pause: ReturnType<typeof setTimeout> | undefined;
    const deadline = setTimeout(() => {
      stopped = true;
      setWorking(false);
      setError("La generación está tardando más de lo esperado. Puedes continuar consultando este mismo trabajo o cerrar sin borrar los archivos.");
    }, waitLimitMs);

    async function generate() {
      setWorking(true);
      setError("");
      try {
        if (!creation.current) creation.current = enqueueGenerationAction(request);
        const created = await creation.current;
        if (created.ok) setJobId(created.data.jobId);
        if (stopped) return;
        if (!created.ok) {
          creation.current = null;
          throw new Error(created.error);
        }
        for (;;) {
          const result = await advanceGenerationAction(created.data.jobId);
          if (stopped) return;
          if (!result.ok) throw new Error(result.error);
          setProgress(result.data);
          if (result.data.done) { setWorking(false); return; }
          await new Promise<void>(resolve => {
            wake = resolve;
            pause = setTimeout(resolve, 350);
          });
          if (stopped) return;
        }
      } catch (failure) {
        if (!stopped) {
          setWorking(false);
          setError(failure instanceof Error ? failure.message : "No se pudo completar la generación.");
        }
      } finally {
        clearTimeout(deadline);
      }
    }
    void generate();
    return () => {
      stopped = true;
      clearTimeout(deadline);
      clearTimeout(pause);
      wake?.();
    };
  }, [open, request, attempt]);

  const title = working ? "Generando archivos…" : error ? "Generación interrumpida" : progress?.failed ? "Generación finalizada con errores" : "Archivos listos";
  return (
    <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
      closedby={working ? "none" : "closerequest"}
      onCancel={event => { if (working) event.preventDefault(); }}
      onClose={onClose}
      className="m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-5 text-foreground shadow-xl backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-black/70 md:p-7">
      <h1 id={titleId} tabIndex={-1} autoFocus className="flex items-center gap-3 text-xl font-semibold">
        {working ? <LoaderCircle aria-hidden="true" className="size-5 shrink-0 motion-safe:animate-spin" /> : null}{title}
      </h1>
      <p id={descriptionId} className="mt-3 text-sm text-muted-foreground">
        {working ? "Espera mientras preparamos tus archivos. La app está bloqueada para evitar cambios y solicitudes duplicadas."
          : "Los resultados quedan guardados en el historial de cada colaborador."}
      </p>
      <div role="status" aria-live="polite" className="mt-5 grid gap-2">
        <p className="text-sm">{progress ? `${progress.settled} de ${progress.total} archivos procesados · ${progress.completed} disponibles · ${progress.failed} con error` : "Preparando la generación…"}</p>
        <progress aria-label="Archivos procesados" max={progress?.total || 1} value={progress?.settled ?? 0} className="h-2 w-full accent-primary" />
      </div>
      {request.deliveryMode === "automatic" ? <p className="mt-3 text-xs text-muted-foreground">Preparar los archivos no confirma el envío de correos. El estado de entrega se consulta en el historial.</p> : null}
      {error ? <p role="alert" className="mt-4 rounded-lg border border-destructive/40 p-3 text-sm">{error}</p> : null}
      {progress?.items.length ? (
        <ul aria-label="Archivos de esta generación" className="mt-5 grid gap-3">
          {progress.items.map(item => (
            <li key={item.id} className="min-w-0 rounded-xl border border-border p-3">
              <p className="break-words text-sm font-medium">{item.name} · {item.product === "signature" ? "Firma" : "Perfil"}</p>
              {item.error ? <p className="mt-1 break-words text-sm text-muted-foreground">{item.error}</p>
                : <p className="mt-1 text-xs text-muted-foreground">{item.downloadUrl ? "Archivo listo" : item.status === "processing" ? "Generando…" : item.status === "pending" ? "Pendiente" : "No disponible"}</p>}
              {item.downloadUrl ? <a download href={item.downloadUrl} className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">Descargar archivo</a> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {!working ? (
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          {error ? <Button type="button" onClick={() => setAttempt(current => current + 1)}>Continuar</Button> : null}
          <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>Cerrar</Button>
        </div>
      ) : null}
      {!working && jobId ? <p className="mt-3 text-xs text-muted-foreground">Cerrar no borra esta generación. Puedes volver a abrir los resultados sin crear otra.</p> : null}
    </dialog>
  );
}
