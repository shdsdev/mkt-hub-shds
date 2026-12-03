"use client";

import { useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, FileOutput, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { GenerationData, GenerationRequest, Product } from "@/modules/signatures";
import { SignatureSectionNav } from "../signature-section-nav";
import { GenerationProgressDialog } from "./generation-progress-dialog";

const pageSize = 25;
const productLabels: Record<Product, string> = { signature: "Firmas corporativas", profile: "Perfiles" };

export function GenerationScreen({ initialData }: { initialData: GenerationData }) {
  const initialCompanyId = initialData.companies.find(company => company.active)?.id ?? "";
  const initialPublished = initialData.publishedProducts[initialCompanyId] ?? [];
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [products, setProducts] = useState<Product[]>(initialPublished.length ? [initialPublished[0]] : []);
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [deliveryMode, setDeliveryMode] = useState<"manual" | "automatic">("manual");
  const [acknowledged, setAcknowledged] = useState(false);
  const [run, setRun] = useState<{ request: GenerationRequest; key: number } | null>(null);
  const [progressOpen, setProgressOpen] = useState(false);
  const submitting = useRef(false);
  const pending = progressOpen;
  const company = initialData.companies.find(item => item.id === companyId);
  const published = initialData.publishedProducts[companyId] ?? [];
  const people = useMemo(() => initialData.collaborators.filter(person => person.companies.some(link => link.companyId === companyId && link.active)), [initialData.collaborators, companyId]);
  const pages = Math.max(1, Math.ceil(people.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visible = people.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectedSet = new Set(selected);
  const expected = selected.length * products.length;
  const toggleProduct = (product: Product) => setProducts(current => current.includes(product) ? current.filter(item => item !== product) : [...current, product]);
  const toggleAllVisible = () => setSelected(current => visible.every(person => current.includes(person.id)) ? current.filter(id => !visible.some(person => person.id === id)) : [...new Set([...current, ...visible.map(person => person.id)])].slice(0, 300));
  const request: GenerationRequest = { companyId, collaboratorIds: selected, products, deliveryMode, channel: "email", acknowledgedAutomaticEmail: acknowledged };
  const submit = () => {
    if (submitting.current) return;
    submitting.current = true;
    setRun(current => ({ request, key: (current?.key ?? 0) + 1 }));
    setProgressOpen(true);
  };
  return <div className="flex min-w-0 flex-col gap-6">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-sm text-muted-foreground">Utilidades / Generador de firmas</p><h1 className="font-heading text-3xl font-semibold tracking-tight">Generaciones</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Elegí colaboradores, productos y forma de entrega. Nada se genera ni se envía hasta confirmar explícitamente.</p></div>
      <FileOutput aria-hidden="true" className="size-9 text-muted-foreground" />
    </header>
      <SignatureSectionNav active="generation" />
    <section className="grid gap-4 rounded-2xl border border-border bg-card p-4 md:grid-cols-3 md:p-6">
      <label className="grid gap-2 text-sm font-medium">Empresa<Select value={companyId} onValueChange={value => { if (value) { setCompanyId(value); setProducts((initialData.publishedProducts[value] ?? []).slice(0, 1)); setSelected([]); setPage(1); } }}><SelectTrigger aria-label="Empresa"><SelectValue>{company?.name ?? "Selecciona una empresa"}</SelectValue></SelectTrigger><SelectContent>{initialData.companies.filter(item => item.active).map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></label>
      <fieldset className="grid gap-2"><legend className="text-sm font-medium">Productos</legend><div className="flex flex-wrap gap-4">{(["signature", "profile"] as Product[]).map(product => <Checkbox key={product} label={productLabels[product]} checked={products.includes(product)} disabled={!published.includes(product)} onChange={() => toggleProduct(product)} />)}</div><p className="text-xs text-muted-foreground">{published.length ? "Solo se pueden elegir productos con plantilla publicada." : "Esta empresa todavía no tiene plantillas publicadas."}</p></fieldset>
      <fieldset className="grid gap-2"><legend className="text-sm font-medium">Entrega</legend><div className="flex flex-wrap gap-4"><Checkbox label="Preparar para descarga manual" checked={deliveryMode === "manual"} onChange={() => { setDeliveryMode("manual"); setAcknowledged(false); }} /><Checkbox label="Envío automático por correo" checked={deliveryMode === "automatic"} onChange={() => setDeliveryMode("automatic")} /></div>{deliveryMode === "automatic" ? <Checkbox label="Confirmo que se enviará un correo a cada destinatario." checked={acknowledged} onChange={setAcknowledged} /> : <p className="text-xs text-muted-foreground">La descarga manual es el modo predeterminado y no envía correos.</p>}</fieldset>
    </section>
    <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-card p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Seleccionar colaboradores</h2><p className="text-sm text-muted-foreground">{selected.length} seleccionados · máximo 300 · {expected} archivos esperados</p></div><Button type="button" disabled={!visible.length || selected.length >= 300 && !visible.every(person => selectedSet.has(person.id))} onClick={toggleAllVisible}>{visible.length && visible.every(person => selectedSet.has(person.id)) ? "Quitar página" : "Seleccionar página"}</Button></div>
      {!people.length ? <div className="flex flex-col items-center gap-3 py-14 text-center"><Users aria-hidden="true" className="size-9 text-muted-foreground" /><h3 className="font-medium">No hay colaboradores activos</h3><p className="text-sm text-muted-foreground">Agregá o activá colaboradores en esta empresa antes de generar.</p></div> : <div tabIndex={0} role="region" aria-label="Colaboradores disponibles desplazable" className="max-w-full overflow-auto rounded-xl border border-border"><table className="w-full min-w-[650px] text-left text-sm"><caption className="sr-only">Colaboradores disponibles para generación</caption><thead className="bg-muted/50"><tr><th scope="col" className="w-12 p-4"><span className="sr-only">Seleccionar</span></th><th scope="col" className="p-4">Colaborador</th><th scope="col" className="p-4">Número</th><th scope="col" className="p-4">Correo</th></tr></thead><tbody>{visible.map(person => <tr key={person.id} className="border-t border-border"><td className="p-4"><Checkbox label={`Seleccionar ${person.fullName}`} checked={selectedSet.has(person.id)} onChange={checked => setSelected(current => checked ? [...current, person.id].slice(0, 300) : current.filter(id => id !== person.id))} /></td><th scope="row" className="p-4 font-medium">{person.fullName}</th><td className="p-4 whitespace-nowrap">{person.employeeNumber}</td><td className="p-4">{person.email}</td></tr>)}</tbody></table></div>}
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Página {currentPage} de {pages}</p><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft data-icon="inline-start" />Anterior</Button><Button type="button" variant="outline" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Siguiente<ChevronRight data-icon="inline-end" /></Button></div></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><p className="text-sm text-muted-foreground">{expected ? `${expected} archivos por generar.` : "Selecciona al menos un colaborador para continuar."}</p><Button type="button" disabled={pending || !selected.length || !products.length || !published.length || deliveryMode === "automatic" && !acknowledged} onClick={submit}><Check data-icon="inline-start" />{pending ? "Generando…" : "Generar archivos"}</Button></div>
    </section>
    {run ? <>
      <Button type="button" variant="outline" className="self-start" onClick={() => { submitting.current = true; setProgressOpen(true); }}>Ver archivos de la última generación</Button>
      <GenerationProgressDialog key={run.key} open={progressOpen} request={run.request} onClose={() => { submitting.current = false; setProgressOpen(false); }} />
    </> : null}
  </div>;
}
