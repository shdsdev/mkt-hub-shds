"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readExternalTrackingAction, requestExternalTrackingCodeAction, submitExternalCorrectionAction, verifyExternalTrackingCodeAction } from "../../actions";

export function ExternalTrackingView({ token }: { token: string }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sessionToken, setSessionToken] = useState<string>();
  const [view, setView] = useState<{ status: string; lines: Array<{ id: string; fullName: string; companyName: string; products: string[]; status: string; correctionNote?: string | null; editable?: { email: string; position: string } }> }>();
  const [corrections, setCorrections] = useState<Record<string, { email: string; position: string }>>({});
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  return <section className="rounded-2xl border border-border bg-card p-5">
    {!sessionToken ? <div className="grid gap-3">
      <label className="grid gap-2 text-sm font-medium">Correo del solicitante<Input type="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
      <div className="flex gap-2"><Button type="button" disabled={pending} onClick={() => startTransition(async () => {
        const result = await requestExternalTrackingCodeAction(token, email);
        setMessage(result.ok ? "Código enviado." : result.error);
      })}>Enviar código</Button>
        <Input value={code} onChange={event => setCode(event.target.value)} placeholder="Código" inputMode="numeric" aria-label="Código de seguimiento" />
        <Button type="button" variant="outline" disabled={pending || !code} onClick={() => startTransition(async () => {
          const result = await verifyExternalTrackingCodeAction(token, email, code);
          if (result.ok) {
            setSessionToken(result.sessionToken);
            const current = await readExternalTrackingAction(token, result.sessionToken);
            if (current.ok) setView(current.view);
            else setMessage(current.error);
          } else setMessage(result.error);
        })}>Consultar</Button>
      </div>
    </div> : null}
    {message ? <p className="mt-3 text-sm text-muted-foreground" role="status">{message}</p> : null}
    {view ? <div className="mt-5 grid gap-3" aria-live="polite">
      {view.lines.map(line => <article key={line.id} className="rounded-xl border border-border p-4">
        <div className="flex flex-wrap justify-between gap-2"><h2 className="font-medium">{line.fullName}</h2><span className="text-sm text-muted-foreground">{line.companyName}</span></div>
        <p className="mt-2 text-sm">Productos: {line.products.join(" y ")}</p>
        <p className="mt-1 text-sm text-muted-foreground">Estado: {line.status}</p>
        {line.correctionNote ? <p className="mt-2 text-sm text-amber-700">{line.correctionNote}</p> : null}
        {line.status === "correction_required" && line.editable ? <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Input aria-label={`Correo de corrección para ${line.fullName}`} value={corrections[line.id]?.email ?? line.editable.email} onChange={event => setCorrections(current => ({ ...current, [line.id]: { email: event.target.value, position: current[line.id]?.position ?? line.editable!.position } }))} />
          <Input aria-label={`Cargo de corrección para ${line.fullName}`} value={corrections[line.id]?.position ?? line.editable.position} onChange={event => setCorrections(current => ({ ...current, [line.id]: { email: current[line.id]?.email ?? line.editable!.email, position: event.target.value } }))} />
          <Button type="button" size="sm" disabled={pending} onClick={() => startTransition(async () => {
            const result = await submitExternalCorrectionAction(token, sessionToken!, line.id, corrections[line.id] ?? line.editable!);
            setMessage(result.ok ? "Corrección enviada para revisión." : result.error);
            if (result.ok) {
              const current = await readExternalTrackingAction(token, sessionToken!);
              if (current.ok) setView(current.view);
            }
          })}>Enviar corrección</Button>
        </div> : null}
      </article>)}
    </div> : null}
  </section>;
}
