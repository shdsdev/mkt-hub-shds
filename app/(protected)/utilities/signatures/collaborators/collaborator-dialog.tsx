"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/checkbox";
import type { CatalogEntry, Collaborator, Company } from "@/modules/signatures";
import { buildClientGenerationItemLog, normalizePersonName, type ClientCollaboratorGenerationHistory } from "@/modules/signatures/client";
import { saveCollaboratorAction } from "../actions";
import { Choice } from "./choice";

type Data = { companies: Company[]; catalogs: CatalogEntry[]; generationHistory?: ClientCollaboratorGenerationHistory[] };

function liveName(value: string) {
  const normalized = normalizePersonName(value);
  return value.endsWith(" ") && normalized ? `${normalized} ` : normalized;
}

function legacyNameParts(collaborator?: Collaborator) {
  const words = collaborator?.fullName.split(/\s+/u).filter(Boolean) ?? [];
  return {
    givenName: collaborator?.givenName ?? words[0] ?? "",
    paternalSurname: collaborator?.paternalSurname ?? words[1] ?? "",
    maternalSurname: collaborator?.maternalSurname ?? words.slice(2).join(" "),
  };
}

const generationStatusLabels: Record<string, string> = {
  pending: "Pendiente",
  processing: "Procesando",
  completed: "Completado",
  failed: "Con error",
  cancelled: "Cancelado",
  held: "En espera",
};

export function CollaboratorDialog({
  open,
  collaborator,
  data,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  collaborator?: Collaborator;
  data: Data;
  onOpenChange: (open: boolean) => void;
  onSaved: (collaborator: Collaborator) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const triggerName = collaborator ? `Editar ${collaborator.fullName}` : "Nuevo colaborador";
  const closeDialog = () => {
    const dialog = dialogRef.current;
    if (dialog && typeof dialog.close === "function") dialog.close();
    else {
      dialog?.removeAttribute("open");
      onOpenChange(false);
    }
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const close = () => onOpenChange(false);
    dialog.addEventListener("close", close);
    if (open && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      setPortalContainer(dialog);
    }
    if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      setPortalContainer(null);
    }
    return () => dialog.removeEventListener("close", close);
  }, [open, onOpenChange]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="collaborator-dialog-title"
      className="m-auto max-h-[90vh] w-[min(94vw,820px)] overflow-y-auto rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/50"
    >
      <div className="p-5 md:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 id="collaborator-dialog-title" className="text-xl font-semibold">{triggerName}</h1>
            <p className="mt-1 text-sm text-muted-foreground">Los nombres se guardan separados y se muestran con iniciales mayúsculas.</p>
          </div>
          <Button type="button" variant="ghost" aria-label="Cerrar formulario" onClick={closeDialog}><X aria-hidden="true" /></Button>
        </div>
        <CollaboratorForm key={collaborator?.id ?? "new"} collaborator={collaborator} data={data} portalContainer={portalContainer} onCancel={closeDialog} onSaved={onSaved} />
      </div>
    </dialog>
  );
}

function CollaboratorForm({ collaborator, data, portalContainer, onSaved, onCancel }: { collaborator?: Collaborator; data: Data; portalContainer: HTMLElement | null; onSaved: (collaborator: Collaborator) => void; onCancel: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const parts = legacyNameParts(collaborator);
  const [givenName, setGivenName] = useState(parts.givenName);
  const [paternalSurname, setPaternalSurname] = useState(parts.paternalSurname);
  const [maternalSurname, setMaternalSurname] = useState(parts.maternalSurname);
  const [selected, setSelected] = useState(collaborator?.companies.filter(company => company.active).map(company => company.companyId) ?? []);
  const [position, setPosition] = useState(collaborator?.positionId ?? "");
  const [department, setDepartment] = useState(collaborator?.departmentId ?? "");
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  return (
    <form aria-label="Datos del colaborador" onSubmit={event => {
      event.preventDefault();
      setError("");
      const form = new FormData(event.currentTarget);
      if (!collaborator && !selected.length) { setError("Selecciona al menos una empresa."); return; }
      start(async () => {
        try {
          const result = await saveCollaboratorAction(collaborator?.id, {
            employeeNumber: String(form.get("employeeNumber") ?? ""),
            givenName,
            paternalSurname,
            maternalSurname,
            email: String(form.get("email") ?? ""),
            phone: String(form.get("phone") ?? ""),
            positionId: position || null,
            departmentId: department || null,
            expectedRevision: collaborator?.revision,
            companies: data.companies
              .filter(company => selected.includes(company.id) || collaborator?.companies.some(link => link.companyId === company.id))
              .map(company => ({ companyId: company.id, active: selected.includes(company.id) })),
          });
          if (result.ok) onSaved(result.data);
          else setError(result.error);
        } catch { setError("No se pudo guardar. Revisa la conexión y vuelve a intentarlo."); }
      });
    }} className="mt-6 flex flex-col gap-6">
      {error ? <p ref={errorRef} tabIndex={-1} role="alert" className="text-sm text-destructive">{error}</p> : null}
      <fieldset disabled={pending} className="grid min-w-0 gap-4 md:grid-cols-2">
        <legend className="sr-only">Datos del colaborador</legend>
        <div className="flex min-w-0 flex-col gap-2 md:col-span-2"><label htmlFor="collaborator-given-name" className="text-sm font-medium">Nombre(s) obligatorio</label><Input id="collaborator-given-name" name="givenName" required maxLength={100} value={givenName} onChange={event => setGivenName(liveName(event.target.value))} autoComplete="given-name" /></div>
        <div className="flex min-w-0 flex-col gap-2"><label htmlFor="collaborator-paternal-surname" className="text-sm font-medium">Apellido paterno obligatorio</label><Input id="collaborator-paternal-surname" name="paternalSurname" required maxLength={100} value={paternalSurname} onChange={event => setPaternalSurname(liveName(event.target.value))} autoComplete="family-name" /></div>
        <div className="flex min-w-0 flex-col gap-2"><label htmlFor="collaborator-maternal-surname" className="text-sm font-medium">Apellido materno</label><Input id="collaborator-maternal-surname" name="maternalSurname" maxLength={100} value={maternalSurname} onChange={event => setMaternalSurname(liveName(event.target.value))} /></div>
        <div className="flex min-w-0 flex-col gap-2"><label htmlFor="collaborator-employee-number" className="text-sm font-medium">Número de empleado</label><p id="number-hint" className="text-xs text-muted-foreground">Vacío: asignación secuencial EMP-000001.</p><Input id="collaborator-employee-number" name="employeeNumber" maxLength={64} defaultValue={collaborator?.employeeNumber ?? ""} aria-describedby="number-hint" /></div>
        <div className="flex min-w-0 flex-col gap-2"><label htmlFor="collaborator-email" className="text-sm font-medium">Correo electrónico obligatorio</label><Input id="collaborator-email" name="email" type="email" required maxLength={254} defaultValue={collaborator?.email ?? ""} autoComplete="email" /></div>
        <div className="flex min-w-0 flex-col gap-2"><label htmlFor="collaborator-phone" className="text-sm font-medium">Teléfono</label><Input id="collaborator-phone" name="phone" type="tel" maxLength={80} defaultValue={collaborator?.phone ?? ""} autoComplete="tel" /></div>
        <Choice label="Puesto" disabled={pending} value={position} portalContainer={portalContainer} onChange={setPosition} options={[{ value: "", label: "Sin puesto" }, ...data.catalogs.filter(catalog => catalog.kind === "position" && catalog.active).map(catalog => ({ value: catalog.id, label: catalog.name }))]} />
        <Choice label="Área" disabled={pending} value={department} portalContainer={portalContainer} onChange={setDepartment} options={[{ value: "", label: "Sin área" }, ...data.catalogs.filter(catalog => catalog.kind === "department" && catalog.active).map(catalog => ({ value: catalog.id, label: catalog.name }))]} />
      </fieldset>
      <fieldset disabled={pending} className="flex flex-col gap-3"><legend className="mb-3 text-sm font-medium">Empresas y actividad {collaborator ? "" : "(al menos una obligatoria)"}</legend><p className="text-sm text-muted-foreground">Desmarcar desactiva la asociación sin eliminar el historial.</p><div className="flex flex-wrap gap-6">{data.companies.map(company => <Checkbox key={company.id} label={`${company.name}${company.active ? "" : " (empresa inactiva)"}`} checked={selected.includes(company.id)} disabled={!company.active && !selected.includes(company.id)} onChange={checked => setSelected(current => checked ? [...current, company.id] : current.filter(id => id !== company.id))} />)}</div>{!data.companies.length ? <p>No hay empresas disponibles. Configúralas desde Configuración.</p> : null}</fieldset>
       {collaborator ? <section aria-labelledby="collaborator-generation-history-title" className="rounded-xl border border-border bg-muted/20 p-4"><h2 id="collaborator-generation-history-title" className="font-medium">Historial de generaciones</h2>{(() => { const history = data.generationHistory?.filter(item => item.collaboratorId === collaborator.id) ?? []; return history.length ? <div className="mt-3 grid gap-2">{history.map(item => <details key={item.itemId} className="rounded-lg border border-border bg-background/40 p-3"><summary className="cursor-pointer text-sm font-medium">{item.companyName} · {item.type === "signature" ? "Firma" : "Perfil"} · {generationStatusLabels[item.generationStatus] ?? item.generationStatus} · {item.createdAt.toLocaleString("es-MX")}</summary><div className="mt-3 grid gap-3"><pre className="max-w-full overflow-x-auto whitespace-pre-wrap rounded-lg bg-black/50 p-3 font-mono text-xs text-muted-foreground">{buildClientGenerationItemLog(item).join("\n")}</pre><div className="flex flex-wrap gap-3 text-sm"><a className="text-primary underline-offset-4 hover:underline" href={`/utilities/signatures/history/${item.jobId}`}>Ver generación</a>{item.generationStatus === "completed" ? <a className="text-primary underline-offset-4 hover:underline" href={`/utilities/signatures/history/${item.jobId}/items/${item.itemId}`}>Descargar archivo</a> : <span className="text-xs text-muted-foreground">Corrige la plantilla y crea una nueva generación para descargarlo.</span>}</div></div></details>)}</div> : <p className="mt-2 text-sm text-muted-foreground">Este colaborador todavía no tiene archivos generados.</p>; })()}</section> : null}
       <p className="text-sm text-muted-foreground">Los archivos existentes se conservan; guardar no genera ni envía archivos.</p>
      <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={pending} onClick={onCancel}>Cancelar</Button><Button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar colaborador"}</Button></div>
    </form>
  );
}
