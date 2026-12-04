"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/checkbox";
import type { CatalogEntry, Company, ExternalRequestSettingsRecord, SignatureSettings } from "@/modules/signatures";
import { CompanyBadge } from "../company-badge";
import { SignatureSectionNav } from "../signature-section-nav";
import { CompanyColorPicker } from "./company-color-picker";
import { CompanyColorEditor } from "./company-color-editor";
import {
  createCatalogSettingsAction,
  createCompanySettingsAction,
  deleteCatalogSettingsAction,
  deleteCompanySettingsAction,
  type DirectoryActionState,
  updateSignatureSettingsAction,
  updateExternalRequestSettingsAction,
  createExternalRequestLinkAction,
  type ExternalRequestLinkActionState,
  type SignatureSettingsActionState,
} from "./actions";

const initialState: SignatureSettingsActionState = {};
const initialDirectoryState: DirectoryActionState = {};
const initialLinkState: ExternalRequestLinkActionState = {};

type SettingsData = {
  settings: SignatureSettings;
  externalRequestSettings?: ExternalRequestSettingsRecord;
  companies: Company[];
  catalogs: CatalogEntry[];
};

function DeleteDirectoryButton({ label, onDelete, onDeleted }: {
  label: string;
  onDelete: () => Promise<SignatureSettingsActionState>;
  onDeleted: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();

  function remove() {
    startTransition(async () => {
      const result = await onDelete();
      if (!result.ok) {
        setError(result.error ?? "No se pudo eliminar.");
        setConfirming(false);
        return;
      }
      setError(undefined);
      setConfirming(false);
      onDeleted();
    });
  }

  if (!confirming) {
    return <div className="grid gap-1">
      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(true)}>{pending ? "Eliminando…" : "Eliminar"}</Button>
      {error ? <p role="alert" className="max-w-64 text-xs text-destructive">{error}</p> : null}
    </div>;
  }

  return <div className="flex flex-wrap items-center justify-end gap-2">
    <span className="text-xs text-muted-foreground">¿Eliminar {label}?</span>
    <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={remove}>{pending ? "Eliminando…" : "Confirmar"}</Button>
    <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>Cancelar</Button>
    {error ? <p role="alert" className="w-full text-xs text-destructive">{error}</p> : null}
  </div>;
}

export function SettingsScreen({ data }: { data: SettingsData }) {
  const [state, action, pending] = useActionState(updateSignatureSettingsAction, initialState);
  const [catalogState, catalogAction, catalogPending] = useActionState(createCatalogSettingsAction, initialDirectoryState);
  const [companyState, companyAction, companyPending] = useActionState(createCompanySettingsAction, initialDirectoryState);
  const [externalState, externalAction, externalPending] = useActionState(updateExternalRequestSettingsAction, initialState);
  const [linkState, linkAction, linkPending] = useActionState(createExternalRequestLinkAction, initialLinkState);
  const externalSettings = data.externalRequestSettings ?? {
    organizationId: data.settings.organizationId,
    enabled: true,
    verificationRequired: true,
    authorizedDomainsOnly: true,
    trackingEnabled: true,
    adminEmailNotifications: true,
    requesterEmailNotifications: true,
    collaboratorEmailNotifications: true,
    authorizedDomains: [],
    availableProducts: ["signature", "profile"] as const,
    defaultDeliveryDestination: "requester" as const,
  };
  const [companies, setCompanies] = useState(data.companies);
  const [companyColor, setCompanyColor] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [catalogs, setCatalogs] = useState(data.catalogs);
  const [deliveryDestination, setDeliveryDestination] = useState(externalSettings.defaultDeliveryDestination);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const persistedDefaults = {
    deliveryMode: data.settings.defaultDeliveryMode,
    channel: data.settings.defaultChannel,
    maxBatchSize: String(data.settings.maxBatchSize),
  };
  const defaultsKey = JSON.stringify([data.settings.organizationId, ...Object.values(persistedDefaults)]);
  const [savedDefaultsKey, setSavedDefaultsKey] = useState(defaultsKey);
  const [defaults, setDefaults] = useState(persistedDefaults);
  // Directory revalidation must not discard edits unless the saved defaults actually changed.
  if (savedDefaultsKey !== defaultsKey) {
    setSavedDefaultsKey(defaultsKey);
    setDefaults(persistedDefaults);
  }

  useEffect(() => {
    if (companyState.company) setCompanies(current => current.some(company => company.id === companyState.company?.id) ? current : [...current, companyState.company!]);
  }, [companyState.company]);
  useEffect(() => {
    if (catalogState.catalog) setCatalogs(current => current.some(catalog => catalog.id === catalogState.catalog?.id) ? current : [...current, catalogState.catalog!]);
  }, [catalogState.catalog]);
  useEffect(() => {
    setDeliveryDestination(externalSettings.defaultDeliveryDestination);
  }, [externalSettings.defaultDeliveryDestination]);

  const formUrl = linkState.formToken
    ? `${typeof window === "undefined" ? "" : window.location.origin}/request/signatures/${linkState.formToken}`
    : null;

  async function copyFormUrl() {
    if (!formUrl) return;
    try {
      await navigator.clipboard.writeText(formUrl);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header>
        <p className="text-sm text-muted-foreground">Utilidades / Generador de firmas</p>
        <h1 className="mt-2 font-heading text-3xl font-semibold">Configuración</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Administra empresas, puestos, áreas y valores predeterminados de esta organización.</p>
      </header>
      <SignatureSectionNav active="settings" />

      <section className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5 md:p-7">
          <h2 className="text-lg font-semibold">Empresas</h2>
          <p className="mt-1 text-sm text-muted-foreground">Agrega todas las empresas disponibles para asociarlas a colaboradores y plantillas.</p>
          <form action={companyAction} className="mt-5 grid gap-4">
            <label className="grid gap-2 text-sm font-medium">Código<Input name="code" required maxLength={64} placeholder="SHADES" /></label>
            <label className="grid gap-2 text-sm font-medium">Nombre<Input name="name" required maxLength={160} placeholder="Shades de México" value={companyName} onChange={event => setCompanyName(event.target.value)} /></label>
            <CompanyColorPicker name={companyName} value={companyColor} onChange={setCompanyColor} disabled={companyPending} />
            <Button type="submit" disabled={companyPending}>{companyPending ? "Guardando…" : "Agregar empresa"}</Button>
            {companyState.company ? <p role="status" className="text-sm text-muted-foreground">Empresa agregada.</p> : null}
            {companyState.error ? <p role="alert" className="text-sm text-destructive">{companyState.error}</p> : null}
          </form>
          <ul className="mt-6 divide-y divide-border rounded-xl border border-border">
            {companies.map(company => (
              <li key={company.id} className="min-w-0 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2"><CompanyBadge company={company} /><span className="break-all text-muted-foreground">{company.code}</span></div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">{company.active ? "Activa" : "Inactiva"}</span>
                    <DeleteDirectoryButton
                      label={`la empresa ${company.name}`}
                      onDelete={() => deleteCompanySettingsAction(company.id)}
                      onDeleted={() => setCompanies(current => current.filter(entry => entry.id !== company.id))}
                    />
                  </div>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring">Cambiar color</summary>
                  <CompanyColorEditor company={company} onSaved={updated => setCompanies(current => current.map(entry => entry.id === updated.id ? updated : entry))} />
                </details>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 md:p-7">
          <h2 className="text-lg font-semibold">Puestos y áreas</h2>
          <p className="mt-1 text-sm text-muted-foreground">Administra los valores que aparecerán al crear o editar colaboradores.</p>
          <form action={catalogAction} className="mt-5 grid gap-4">
            <label className="grid gap-2 text-sm font-medium">Tipo de catálogo
              <Select name="kind" defaultValue="position">
                <SelectTrigger aria-label="Tipo de catálogo"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="position">Puesto</SelectItem><SelectItem value="department">Área</SelectItem></SelectContent>
              </Select>
            </label>
            <label className="grid gap-2 text-sm font-medium">Nuevo valor<Input name="name" required maxLength={160} /></label>
            <Button type="submit" disabled={catalogPending}>{catalogPending ? "Guardando…" : "Agregar al catálogo"}</Button>
            {catalogState.catalog ? <p role="status" className="text-sm text-muted-foreground">Valor agregado.</p> : null}
            {catalogState.error ? <p role="alert" className="text-sm text-destructive">{catalogState.error}</p> : null}
          </form>
          <div className="mt-6 grid gap-3 sm:grid-cols-2" aria-label="Catálogos de puestos y áreas">
            {(["position", "department"] as const).map(kind => (
              <details key={kind} className="group rounded-xl border border-border bg-background/20">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3 text-sm font-medium outline-none marker:hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
                  <span>{kind === "position" ? "Puestos" : "Áreas"}</span>
                  <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-180">⌄</span>
                </summary>
                <ul className="divide-y divide-border border-t border-border">
                  {catalogs.filter(catalog => catalog.kind === kind).map(catalog => (
                    <li key={catalog.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <span className="min-w-0 break-words">{catalog.name}</span>
                      <DeleteDirectoryButton
                        label={`«${catalog.name}»`}
                        onDelete={() => deleteCatalogSettingsAction(kind, catalog.id)}
                        onDeleted={() => setCatalogs(current => current.filter(entry => entry.id !== catalog.id))}
                      />
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </section>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 md:p-7">
        <h2 className="text-lg font-semibold">Valores predeterminados</h2>
        <form action={action} className="mt-5 grid max-w-xl gap-5">
          <label className="grid gap-2 text-sm font-medium">Modo de entrega
            <Select name="defaultDeliveryMode" value={defaults.deliveryMode} disabled={pending} onValueChange={value => { if (value === "manual" || value === "automatic") setDefaults(current => ({ ...current, deliveryMode: value })); }}><SelectTrigger aria-label="Modo de entrega"><SelectValue>{defaults.deliveryMode === "manual" ? "Manual" : "Automática por correo"}</SelectValue></SelectTrigger><SelectContent><SelectItem value="manual">Manual</SelectItem><SelectItem value="automatic">Automática por correo</SelectItem></SelectContent></Select>
          </label>
          <label className="grid gap-2 text-sm font-medium">Canal predeterminado
            <Select name="defaultChannel" value={defaults.channel} disabled={pending} onValueChange={value => { if (value === "email" || value === "whatsapp") setDefaults(current => ({ ...current, channel: value })); }}><SelectTrigger aria-label="Canal predeterminado"><SelectValue>{defaults.channel === "email" ? "Email" : "WhatsApp"}</SelectValue></SelectTrigger><SelectContent><SelectItem value="email">Email</SelectItem><SelectItem value="whatsapp">WhatsApp</SelectItem></SelectContent></Select>
          </label>
          <label className="grid max-w-xs gap-2 text-sm font-medium">Límite máximo por lote<input name="maxBatchSize" type="number" min={1} max={10000} value={defaults.maxBatchSize} disabled={pending} onChange={event => setDefaults(current => ({ ...current, maxBatchSize: event.target.value }))} className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" /></label>
          <p className="text-sm text-muted-foreground">La entrega automática envía un correo con los archivos generados; el modo manual no envía archivos por sí solo.</p>
          <Button type="submit" className="self-start" disabled={pending}>{pending ? "Guardando…" : "Guardar configuración"}</Button>
          {state.ok ? <p role="status" className="text-sm text-muted-foreground">Configuración guardada.</p> : null}
          {state.error ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}
        </form>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 md:p-7">
        <h2 className="text-lg font-semibold">Solicitudes externas</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Permite que RH o colaboradores soliciten firmas y perfiles sin acceder a la información interna.</p>
        <form action={externalAction} className="mt-5 grid max-w-2xl gap-4">
          <Checkbox name="externalRequestsEnabled" defaultChecked={externalSettings.enabled} label={<span><span className="block font-medium">Activar solicitudes externas</span><span className="block text-xs text-muted-foreground">Genera una liga para recibir solicitudes.</span></span>} />
          <Checkbox name="verificationRequired" defaultChecked={externalSettings.verificationRequired} label={<span><span className="block font-medium">Verificar correo con código</span><span className="block text-xs text-muted-foreground">Confirma que el solicitante controla su correo.</span></span>} />
          <Checkbox name="authorizedDomainsOnly" defaultChecked={externalSettings.authorizedDomainsOnly} label={<span><span className="block font-medium">Limitar a dominios autorizados</span><span className="block text-xs text-muted-foreground">Solo permite correos de tus empresas.</span></span>} />
          <label className="grid gap-2 text-sm font-medium">Dominios autorizados
            <textarea name="authorizedDomains" defaultValue={externalSettings.authorizedDomains.join(", ")} placeholder="empresa.com, otraempresa.com" className="min-h-20 rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Checkbox name="allowSignature" defaultChecked={externalSettings.availableProducts.includes("signature")} label="Permitir firmas" />
            <Checkbox name="allowProfile" defaultChecked={externalSettings.availableProducts.includes("profile")} label="Permitir perfiles" />
          </div>
          <Checkbox name="trackingEnabled" defaultChecked={externalSettings.trackingEnabled} label="Permitir liga privada de seguimiento" />
          <Checkbox name="adminEmailNotifications" defaultChecked={externalSettings.adminEmailNotifications} label="Avisar por correo al administrador" />
          <Checkbox name="requesterEmailNotifications" defaultChecked={externalSettings.requesterEmailNotifications} label="Avisar por correo al solicitante" />
          <Checkbox name="collaboratorEmailNotifications" defaultChecked={externalSettings.collaboratorEmailNotifications} label="Avisar por correo a colaboradores" />
          <label className="grid gap-2 text-sm font-medium">Destino predeterminado de entrega
            <Select name="defaultDeliveryDestination" value={deliveryDestination} onValueChange={value => {
              if (value === "requester" || value === "collaborators" || value === "both") setDeliveryDestination(value);
            }}>
              <SelectTrigger aria-label="Destino predeterminado"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="requester">Solicitante</SelectItem><SelectItem value="collaborators">Colaboradores</SelectItem><SelectItem value="both">Ambos</SelectItem></SelectContent>
            </Select>
          </label>
          <Button type="submit" className="self-start" disabled={externalPending}>{externalPending ? "Guardando…" : "Guardar solicitudes externas"}</Button>
          {externalState.ok ? <p role="status" className="text-sm text-muted-foreground">Configuración de solicitudes guardada.</p> : null}
          {externalState.error ? <p role="alert" className="text-sm text-destructive">{externalState.error}</p> : null}
        </form>
        <div className="mt-5 border-t border-border pt-4">
            <p className="text-sm font-medium">Liga del formulario</p>
            <p className="mt-1 text-xs text-muted-foreground">Crea una liga nueva para compartir con RH o colaboradores.</p>
            <form action={linkAction} className="mt-3">
              <Button type="submit" variant="outline" disabled={linkPending}>{linkPending ? "Creando…" : "Crear liga"}</Button>
            </form>
            {formUrl ? <div className="mt-3 grid gap-3">
              <output aria-label="Liga del formulario" className="break-all rounded-lg bg-muted p-3 font-mono text-xs">{formUrl}</output>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={copyFormUrl} aria-label="Copiar liga del formulario">
                  {copyStatus === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  {copyStatus === "copied" ? "Copiada" : "Copiar liga"}
                </Button>
                <a
                  href={formUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center justify-center gap-2 rounded-lg border border-input bg-background px-3 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <ExternalLink aria-hidden="true" />
                  Abrir liga
                </a>
              </div>
              <p className="min-h-5 text-sm text-muted-foreground" role="status" aria-live="polite">
                {copyStatus === "failed" ? "No se pudo copiar la liga." : copyStatus === "copied" ? "Liga copiada al portapapeles." : ""}
              </p>
            </div> : null}
            {linkState.error ? <p role="alert" className="mt-2 text-sm text-destructive">{linkState.error}</p> : null}
        </div>
      </section>
    </div>
  );
}
