"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Checkbox } from "@/components/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ExternalRequestFormData, ExternalRequestProduct } from "@/modules/signatures";
import { requestExternalConfirmationAction } from "../actions";
import { EmailDomainField } from "./email-domain-field";

type Person = {
  givenName: string;
  paternalSurname: string;
  maternalSurname: string;
  companies: Array<{ companyId: string; email: string; position: string; phone: string; extension: string; products: ExternalRequestProduct[] }>;
};

type SubmissionStatus =
  | { kind: "sending" }
  | { kind: "success"; email: string }
  | { kind: "error"; message: string };

function emptyPerson(companyId: string): Person {
  return { givenName: "", paternalSurname: "", maternalSurname: "", companies: [{ companyId, email: "", position: "", phone: "", extension: "", products: ["signature"] }] };
}

export function ExternalSignatureRequestForm({ token, data }: { token: string; data: ExternalRequestFormData }) {
  const [email, setEmail] = useState("");
  const [people, setPeople] = useState<Person[]>([emptyPerson(data.companies[0]?.id ?? "")]);
  const [message, setMessage] = useState("");
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [submissionStatus, setSubmissionStatus] = useState<SubmissionStatus>();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pending, startTransition] = useTransition();
  const products = data.settings.availableProducts;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !submissionStatus || dialog.open) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }, [submissionStatus]);

  function updatePerson(index: number, update: Partial<Person>) {
    setPeople(current => current.map((person, personIndex) => personIndex === index ? { ...person, ...update } : person));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmissionStatus({ kind: "sending" });
    startTransition(async () => {
      const result = await requestExternalConfirmationAction(token, email, { people });
      if (result.ok) {
        setConfirmationSent(true);
        setMessage("Te enviamos un enlace. Ábrelo desde tu correo para confirmar y enviar la solicitud.");
        setSubmissionStatus({ kind: "success", email });
      } else {
        setMessage(result.error);
        setSubmissionStatus({ kind: "error", message: result.error });
      }
    });
  }

  function closeStatus() {
    const dialog = dialogRef.current;
    if (dialog?.open && typeof dialog.close === "function") dialog.close();
    else dialog?.removeAttribute("open");
    setSubmissionStatus(undefined);
  }

  return <form className="grid gap-8" onSubmit={submit} aria-labelledby="external-request-heading">
    <fieldset disabled={pending || confirmationSent} className="grid gap-6 disabled:opacity-60">
      <legend id="external-request-heading" className="sr-only">Datos de colaboradores</legend>
      {people.map((person, personIndex) => <section key={personIndex} className="rounded-2xl border border-border bg-card p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Colaborador {personIndex + 1}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Información de la persona que necesita los recursos.</p>
          </div>
          {people.length > 1 ? <Button type="button" variant="ghost" size="sm" onClick={() => setPeople(current => current.filter((_, index) => index !== personIndex))}>Quitar</Button> : null}
        </div>
        <div className="mt-7 grid gap-5 md:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium md:col-span-2">Nombre(s)
            <Input value={person.givenName} onChange={event => updatePerson(personIndex, { givenName: event.target.value })} autoComplete="given-name" required />
          </label>
          <label className="grid gap-2 text-sm font-medium">Apellido paterno
            <Input value={person.paternalSurname} onChange={event => updatePerson(personIndex, { paternalSurname: event.target.value })} autoComplete="family-name" required />
          </label>
          <label className="grid gap-2 text-sm font-medium">Apellido materno
            <Input value={person.maternalSurname} onChange={event => updatePerson(personIndex, { maternalSurname: event.target.value })} autoComplete="additional-name" />
          </label>
        </div>
        <div className="mt-8 grid gap-8">
          {person.companies.map((line, companyIndex) => <div key={`${personIndex}-${companyIndex}`} className="border-t border-border/80 pt-7">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">Datos de la empresa</h3>
              {person.companies.length > 1 ? <span className="text-xs text-muted-foreground">Empresa {companyIndex + 1}</span> : null}
            </div>
            <div className="grid gap-5">
              <div className="grid gap-5 md:grid-cols-2">
              <label className="grid gap-2 text-sm font-medium">Empresa
                <Select value={line.companyId} onValueChange={value => value && updatePerson(personIndex, { companies: person.companies.map((item, index) => index === companyIndex ? { ...item, companyId: value } : item) })} required>
                  <SelectTrigger aria-label="Empresa" className="w-full">
                    <SelectValue placeholder="Selecciona una empresa">
                      {data.companies.find(company => company.id === line.companyId)?.name ?? "Selecciona una empresa"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {data.companies.map(company => <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
              <label className="grid gap-2 text-sm font-medium">Cargo<Input value={line.position} onChange={event => updatePerson(personIndex, { companies: person.companies.map((item, index) => index === companyIndex ? { ...item, position: event.target.value } : item) })} required /></label>
              </div>
              <EmailDomainField
                label="Correo empresarial"
                value={line.email}
                domains={data.settings.authorizedDomains}
                onChange={email => updatePerson(personIndex, { companies: person.companies.map((item, index) => index === companyIndex ? { ...item, email } : item) })}
                required
              />
              <div className="grid gap-5 md:grid-cols-2 md:items-end">
                <label className="grid gap-2 text-sm font-medium">Teléfono (opcional)<Input value={line.phone} onChange={event => updatePerson(personIndex, { companies: person.companies.map((item, index) => index === companyIndex ? { ...item, phone: event.target.value } : item) })} autoComplete="tel" /></label>
                <fieldset className="grid gap-3">
                  <legend className="text-sm font-medium">Qué necesitas</legend>
                  <div className="flex flex-wrap gap-x-5 gap-y-3">
                    {products.map(product => <Checkbox key={product} checked={line.products.includes(product)} onChange={checked => updatePerson(personIndex, { companies: person.companies.map((item, index) => index === companyIndex ? { ...item, products: checked ? [...item.products, product] : item.products.filter(value => value !== product) } : item) })} label={product === "signature" ? "Firma" : "Perfil"} />)}
                  </div>
                </fieldset>
              </div>
            </div>
          </div>)}
        </div>
        <div className="mt-8 flex flex-wrap gap-3 border-t border-border/80 pt-6">
          <Button type="button" variant="outline" size="sm" onClick={() => updatePerson(personIndex, { companies: [...person.companies, { ...emptyPerson(data.companies[0]?.id ?? "").companies[0] }] })}>Agregar empresa</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setPeople(current => [...current, emptyPerson(data.companies[0]?.id ?? "")])}>Agregar colaborador</Button>
        </div>
      </section>)}
    </fieldset>

    <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
      <div className="max-w-2xl">
        <h2 className="text-lg font-semibold tracking-tight">Enviar solicitud</h2>
      <p className="mt-2 text-sm text-muted-foreground">Captura tu correo al final. Recibirás un enlace para confirmar y enviar los datos, sin copiar códigos.</p>
      </div>
      <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <EmailDomainField label="Correo del solicitante" value={email} domains={data.settings.authorizedDomains} onChange={setEmail} placeholder="tu usuario antes del @" required disabled={confirmationSent} />
        <Button type="submit" disabled={pending || confirmationSent} className="w-full lg:w-auto">{pending ? "Enviando enlace…" : "Enviar enlace de confirmación"}</Button>
      </div>
      <p className="mt-3 min-h-5 text-sm text-muted-foreground" role="status" aria-live="polite">{message}</p>
    </section>
    <dialog
      ref={dialogRef}
      aria-labelledby="request-status-title"
      onClose={() => setSubmissionStatus(undefined)}
      {...({ closedby: "any" } as Record<string, string>)}
      className="fixed inset-0 z-50 m-auto max-h-[calc(100dvh-2rem)] w-[min(90vw,32rem)] overflow-y-auto rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/70"
    >
      <div className="grid gap-4 p-6">
        <div>
          <h2 id="request-status-title" className="text-xl font-semibold">
            {submissionStatus?.kind === "sending" ? "Enviando solicitud" : submissionStatus?.kind === "success" ? "Solicitud preparada" : "No pudimos enviar el enlace"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground" role={submissionStatus?.kind === "error" ? "alert" : "status"} aria-live="polite">
            {submissionStatus?.kind === "sending"
              ? "Estamos validando los datos y preparando el correo de confirmación."
              : submissionStatus?.kind === "success"
                ? `Enviamos el enlace de confirmación a ${submissionStatus.email}. Revisa Mailpit o tu bandeja de entrada.`
                : submissionStatus?.message}
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={submissionStatus?.kind === "sending"} onClick={closeStatus}>
            {submissionStatus?.kind === "success" ? "Cerrar" : "Entendido"}
          </Button>
        </div>
      </div>
    </dialog>
  </form>;
}
