"use client";

import { useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { Plus, Upload, Users, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CompanyBadge } from "../company-badge";
import type { Collaborator, CollaboratorGenerationHistory, Company, CatalogEntry } from "@/modules/signatures";
import { Choice } from "./choice";
import { ImportPanel } from "./import-panel";
import { CollaboratorDialog } from "./collaborator-dialog";

type Data = { collaborators: Collaborator[]; companies: Company[]; catalogs: CatalogEntry[]; generationHistory?: CollaboratorGenerationHistory[] };
const emptyOption = { value: "", label: "Todos" };
export function CollaboratorsScreen({ initialData }: { initialData: Data }) {
  const [data, setData] = useState(initialData);
  const [source, setSource] = useState(initialData);
  if (source !== initialData) { setSource(initialData); setData(initialData); }
  const [editing, setEditing] = useState<Collaborator | "new" | null>(null), [importing, setImporting] = useState(false);
  const [query, setQuery] = useState(""), [company, setCompany] = useState(""), [activity, setActivity] = useState(""), [department, setDepartment] = useState(""), [position, setPosition] = useState(""), [page, setPage] = useState(1);
  const filtered = data.collaborators.filter(c => {
    const links = company ? c.companies.filter(l => l.companyId === company) : c.companies;
    return (!company || links.length > 0) && (!activity || (activity === "active" ? links.some(l => l.active) : links.every(l => !l.active))) &&
      (!department || c.departmentId === department) && (!position || c.positionId === position) &&
      `${c.fullName} ${c.email} ${c.employeeNumber}`.toLocaleLowerCase().includes(query.toLocaleLowerCase());
  });
  const pages = Math.max(1, Math.ceil(filtered.length / 20)), currentPage = Math.min(page, pages);
  function filter(setter: (value: string) => void) { return (value: string) => { setter(value); setPage(1); }; }
  function openCollaborator(collaborator: Collaborator) {
    setEditing(collaborator);
    setImporting(false);
  }
  function handleRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, collaborator: Collaborator) {
    if (event.key === "Enter") {
      event.preventDefault();
      openCollaborator(collaborator);
    } else if (event.key === " ") {
      event.preventDefault();
    }
  }
  function handleRowKeyUp(event: KeyboardEvent<HTMLTableRowElement>, collaborator: Collaborator) {
    if (event.key === " ") openCollaborator(collaborator);
  }
  return <div className="flex min-w-0 flex-col gap-6">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-2"><p className="text-sm text-muted-foreground">Utilidades / Generador de firmas</p><h1 className="font-heading text-3xl font-semibold tracking-tight">Colaboradores</h1><p className="max-w-2xl text-sm text-muted-foreground">Un directorio compartido, con actividad independiente por empresa. No se generan archivos ni se envían correos al guardar o importar.</p></div>
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => { setImporting(!importing); setEditing(null); }}><Upload data-icon="inline-start" />Importar CSV / XLSX</Button><Button type="button" onClick={() => { setEditing("new"); setImporting(false); }}><Plus data-icon="inline-start" />Nuevo colaborador</Button></div>
    </header>
     <nav aria-label="Secciones del generador" className="flex flex-wrap gap-2 border-b border-border pb-4"><Badge>Colaboradores</Badge><Link href="/utilities/signatures/requests" className="rounded-lg px-3 py-1 text-sm text-muted-foreground hover:text-foreground">Solicitudes</Link><Link href="/utilities/signatures/templates" className="rounded-lg px-3 py-1 text-sm text-muted-foreground hover:text-foreground">Plantillas</Link><Link href="/utilities/signatures/generation" className="rounded-lg px-3 py-1 text-sm text-muted-foreground hover:text-foreground">Generaciones</Link><Link href="/utilities/signatures/history" className="rounded-lg px-3 py-1 text-sm text-muted-foreground hover:text-foreground">Historial</Link><Link href="/utilities/signatures/settings" className="rounded-lg px-3 py-1 text-sm text-muted-foreground hover:text-foreground">Configuración</Link></nav>
     <CollaboratorDialog open={editing !== null} collaborator={editing === "new" ? undefined : editing ?? undefined} data={data} onOpenChange={open => { if (!open) setEditing(null); }} onSaved={person => { setData(d => ({ ...d, collaborators: d.collaborators.some(c => c.id === person.id) ? d.collaborators.map(c => c.id === person.id ? person : c) : [...d.collaborators, person] })); setEditing(null); }} />
    {importing ? <ImportPanel companies={data.companies} collaborators={data.collaborators} onClose={() => setImporting(false)} /> : null}
    <section className="flex min-w-0 flex-col gap-5 rounded-2xl border border-border bg-card p-4 md:p-6">
      <search aria-label="Filtrar colaboradores" className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-2"><label htmlFor="collaborator-search" className="text-sm font-medium">Buscar</label><div className="relative"><Search aria-hidden="true" className="pointer-events-none absolute top-4 left-3 size-4 text-muted-foreground" /><Input id="collaborator-search" type="search" value={query} onChange={e => filter(setQuery)(e.target.value)} className="min-h-12 pl-10" placeholder="Nombre, correo o número" /></div></div>
        <Choice label="Empresa" value={company} onChange={filter(setCompany)} options={[emptyOption, ...data.companies.map(c => ({ value: c.id, label: c.name }))]} />
        <Choice label="Actividad" value={activity} onChange={filter(setActivity)} options={[emptyOption, { value: "active", label: "Activos" }, { value: "inactive", label: "Inactivos" }]} />
        <Choice label="Área" value={department} onChange={filter(setDepartment)} options={[emptyOption, ...data.catalogs.filter(c => c.kind === "department").map(c => ({ value: c.id, label: c.name }))]} />
        <Choice label="Puesto" value={position} onChange={filter(setPosition)} options={[emptyOption, ...data.catalogs.filter(c => c.kind === "position").map(c => ({ value: c.id, label: c.name }))]} />
      </search>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Directorio</h2><p className="text-sm text-muted-foreground">{filtered.length} colaboradores · Página {currentPage} de {pages}</p></div>
      {!filtered.length ? <div className="flex flex-col items-center gap-3 py-14 text-center"><Users aria-hidden="true" className="size-9 text-muted-foreground" /><h3 className="font-medium">{data.collaborators.length ? "No hay coincidencias" : "No hay colaboradores"}</h3><p className="max-w-md text-sm text-muted-foreground">{data.collaborators.length ? "Prueba otros filtros o términos de búsqueda." : "Agrega el primer colaborador o importa un archivo para revisar los datos antes de guardarlos."}</p></div> :
	        <div className="max-w-full overflow-x-auto rounded-xl border border-border" tabIndex={0} aria-label="Directorio de colaboradores desplazable"><table className="w-full min-w-[1020px] text-left text-sm"><caption className="sr-only">Colaboradores y actividad por empresa</caption><thead className="bg-muted/50"><tr>{["Número", "Nombre", "Correo", "Puesto", "Área", "Empresas y actividad"].map(h => <th key={h} scope="col" className="p-4 font-medium">{h}</th>)}</tr></thead><tbody>{filtered.slice((currentPage - 1) * 20, currentPage * 20).map(c => <tr key={c.id} role="button" tabIndex={0} aria-label={`Editar colaborador ${c.fullName}`} className="cursor-pointer border-t border-border transition-colors hover:bg-muted/30 focus-visible:bg-muted/30 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px]" onClick={() => openCollaborator(c)} onKeyDown={event => handleRowKeyDown(event, c)} onKeyUp={event => handleRowKeyUp(event, c)}><th scope="row" className="p-4 font-medium whitespace-nowrap">{c.employeeNumber}</th><td className="max-w-64 p-4 break-words font-medium">{c.fullName}</td><td className="max-w-72 p-4 break-all text-muted-foreground">{c.email}</td><td className="max-w-48 p-4 break-words">{data.catalogs.find(v => v.id === c.positionId)?.name ?? "Sin puesto"}</td><td className="max-w-48 p-4 break-words text-muted-foreground">{data.catalogs.find(v => v.id === c.departmentId)?.name ?? "Sin área"}</td><td className="p-4"><div className="flex max-w-80 flex-wrap gap-2">{c.companies.map(link => <CompanyBadge key={link.companyId} company={data.companies.find(company => company.id === link.companyId) ?? { id: link.companyId, name: "Empresa" }} active={link.active} />)}</div></td></tr>)}</tbody></table></div>}
      <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</Button><Button type="button" variant="outline" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Siguiente</Button></div>
    </section>
  </div>;
}
