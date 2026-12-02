"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ExternalRequestFormData, ExternalRequestProduct } from "@/modules/signatures";
import {
  requestExternalVerificationCodeAction,
  submitExternalSignatureRequestAction,
  verifyExternalVerificationCodeAction,
} from "../actions";

type Person = {
  fullName: string;
  companies: Array<{ companyId: string; email: string; position: string; phone: string; extension: string; products: ExternalRequestProduct[] }>;
};

function emptyPerson(companyId: string): Person {
  return { fullName: "", companies: [{ companyId, email: "", position: "", phone: "", extension: "", products: ["signature"] }] };
}

export function ExternalSignatureRequestForm({ token, data }: { token: string; data: ExternalRequestFormData }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState<string>();
  const [people, setPeople] = useState<Person[]>([emptyPerson(data.companies[0]?.id ?? "")]);
  const [message, setMessage] = useState("");
  const [trackingToken, setTrackingToken] = useState<string>();
  const [pending, startTransition] = useTransition();
  const products = data.settings.availableProducts;

  function updatePerson(index: number, update: Partial<Person>) {
    setPeople(current => current.map((person, personIndex) => personIndex === index ? { ...person, ...update } : person));
  }

  function submit() {
    if (!verifiedEmail) return;
    startTransition(async () => {
      const result = await submitExternalSignatureRequestAction(token, sessionStorage.getItem(`signature-request-session:${token}`) ?? "", { people });
      if (result.ok) {
        setTrackingToken(result.trackingToken);
        setMessage("Solicitud enviada. Guarda la liga de seguimiento.");
      } else setMessage(result.error);
    });
  }

  if (trackingToken) {
    return <section className="rounded-2xl border border-border bg-card p-6">
      <h2 className="text-xl font-semibold">Solicitud enviada</h2>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <a className="mt-4 inline-flex text-sm font-medium text-primary underline" href={`/request/signatures/tracking/${trackingToken}`}>Abrir seguimiento</a>
    </section>;
  }

  return <div className="grid gap-6">
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="font-semibold">1. Verifica tu correo</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <Input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="tu@empresa.com" aria-label="Correo del solicitante" disabled={Boolean(verifiedEmail)} />
        <Button type="button" disabled={pending || Boolean(verifiedEmail)} onClick={() => startTransition(async () => {
          const result = await requestExternalVerificationCodeAction(token, email);
          setMessage(result.ok ? "Código enviado. Revisa tu correo." : result.error);
        })}>Enviar código</Button>
      </div>
      {!verifiedEmail ? <div className="mt-3 flex gap-2">
        <Input value={code} onChange={event => setCode(event.target.value)} placeholder="Código de 6 dígitos" aria-label="Código de verificación" inputMode="numeric" />
        <Button type="button" variant="outline" disabled={pending || !code} onClick={() => startTransition(async () => {
          const result = await verifyExternalVerificationCodeAction(token, email, code);
          if (result.ok) {
            sessionStorage.setItem(`signature-request-session:${token}`, result.sessionToken);
            setVerifiedEmail(result.email);
            setMessage("Correo verificado.");
          } else setMessage(result.error);
        })}>Verificar</Button>
      </div> : <p className="mt-3 text-sm text-muted-foreground">Verificado: {verifiedEmail}</p>}
      {message && !trackingToken ? <p className="mt-3 text-sm text-muted-foreground" role="status">{message}</p> : null}
    </section>

    <fieldset disabled={!verifiedEmail || pending} className="grid gap-4 disabled:opacity-60">
      <legend className="sr-only">Colaboradores</legend>
      {people.map((person, personIndex) => <section key={personIndex} className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Colaborador {personIndex + 1}</h2>
          {people.length > 1 ? <Button type="button" variant="ghost" size="sm" onClick={() => setPeople(current => current.filter((_, index) => index !== personIndex))}>Quitar</Button> : null}
        </div>
        <label className="mt-4 grid gap-2 text-sm font-medium">Nombre completo
          <Input value={person.fullName} onChange={event => updatePerson(personIndex, { fullName: event.target.value })} required />
        </label>
        <div className="mt-4 grid gap-4">
          {person.companies.map((line, companyIndex) => <div key={`${personIndex}-${companyIndex}`} className="rounded-xl border border-border p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 text-sm font-medium">Empresa
                <select value={line.companyId} onChange={event => updatePerson(personIndex, { companies: person.companies.map((item, index) => index === companyIndex ? { ...item, companyId: event.target.value } : item) })} className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
                  {data.companies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}
                </select>
              </label>
              <label className="grid gap-2 text-sm font-medium">Correo empresarial<Input type="email" value={line.email} onChange={event => updatePerson(personIndex, { companies: person.companies.map((item, index) => index === companyIndex ? { ...item, email: event.target.value } : item) })} required /></label>
              <label className="grid gap-2 text-sm font-medium">Cargo<Input value={line.position} onChange={event => updatePerson(personIndex, { companies: person.companies.map((item, index) => index === companyIndex ? { ...item, position: event.target.value } : item) })} required /></label>
              <label className="grid gap-2 text-sm font-medium">Teléfono (opcional)<Input value={line.phone} onChange={event => updatePerson(personIndex, { companies: person.companies.map((item, index) => index === companyIndex ? { ...item, phone: event.target.value } : item) })} /></label>
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-sm">
              {products.map(product => <label key={product} className="flex items-center gap-2"><input type="checkbox" checked={line.products.includes(product)} onChange={event => updatePerson(personIndex, { companies: person.companies.map((item, index) => index === companyIndex ? { ...item, products: event.target.checked ? [...item.products, product] : item.products.filter(value => value !== product) } : item) })} />{product === "signature" ? "Firma" : "Perfil"}</label>)}
            </div>
          </div>)}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => updatePerson(personIndex, { companies: [...person.companies, { ...emptyPerson(data.companies[0]?.id ?? "").companies[0] }] })}>Agregar empresa</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setPeople(current => [...current, emptyPerson(data.companies[0]?.id ?? "")])}>Agregar colaborador</Button>
        </div>
      </section>)}
      <Button type="button" disabled={!verifiedEmail || pending} onClick={submit}>{pending ? "Enviando…" : "Solicitar generación"}</Button>
    </fieldset>
  </div>;
}
