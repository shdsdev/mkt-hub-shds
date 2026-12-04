"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TemplateEditorData, TemplateDraftInput, TemplateProduct, TemplateScene, UploadedSignatureAsset } from "@/modules/signatures";
import { SignatureSectionNav } from "../signature-section-nav";
import { deletePublishedTemplateAction, getBackgroundSizeAction, previewTemplateAction, publishTemplateAction, saveTemplateDraftAction, updatePublishedTemplateAction } from "./actions";
import { AssetUpload } from "./asset-upload";
import { FieldColorPicker } from "./field-color-picker";
import { SceneEditor } from "./scene-editor";
import { buildEditorPreviewValues, validateTemplateEditorPrerequisites, validateBackgroundSize } from "@/modules/signatures/client";
import { TemplateSizeControls } from "./template-size-controls";
import { useBackgroundSelection } from "./use-background-selection";

const fields = [{ key: "fullName", label: "Nombre completo" }, { key: "employeeNumber", label: "Número de empleado" }, { key: "email", label: "Correo" }, { key: "position", label: "Puesto" }, { key: "department", label: "Área" }, { key: "phone", label: "Teléfono" }, { key: "companyName", label: "Empresa" }] as const;

function initialScene(type: TemplateProduct, backgroundAssetId: string, fontAssetId: string): TemplateScene {
  return { width: type === "signature" ? 400 : 1080, height: type === "signature" ? 100 : 1080, backgroundAssetId, fields: [{ id: "full-name", key: "fullName", required: true, x: 24, y: 24, width: type === "signature" ? 300 : 700, height: type === "signature" ? 28 : 72, fontAssetId, fontSize: type === "signature" ? 18 : 48, color: "#FFFFFF", align: "left" }] };
}

export function TemplatesScreen({ initialData }: { initialData: TemplateEditorData }) {
  const [savedTemplates, setSavedTemplates] = useState(initialData.templates ?? []);
  const firstCompanyId = initialData.companies.find(c => c.active)?.id ?? "";
  const initialTemplate = savedTemplates.find(template => template.companyId === firstCompanyId && template.type === "signature" && template.status === "draft")
    ?? savedTemplates.find(template => template.companyId === firstCompanyId && template.type === "signature" && template.status === "published");
  const [companyId, setCompanyId] = useState(initialTemplate?.companyId ?? firstCompanyId);
  const [type, setType] = useState<TemplateProduct>(initialTemplate?.type ?? "signature");
  const [name, setName] = useState(initialTemplate?.name ?? "Plantilla corporativa");
  const [scene, setScene] = useState<TemplateScene>(() => initialTemplate?.scene ?? initialScene("signature", initialData.assets.find(a => a.kind === "background")?.id ?? "", initialData.assets.find(a => a.kind === "font")?.id ?? ""));
  const [selectedFieldId, setSelectedFieldId] = useState("full-name");
  const [selectedTemplateId, setSelectedTemplateId] = useState(initialTemplate?.id ?? "");
  const [previewImage, setPreviewImage] = useState<{ src: string; width: number; height: number }>();
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>();
  const [editingPublished, setEditingPublished] = useState<{ id: string; name: string; scene: TemplateScene }>();
  const [uploadedAssets, setUploadedAssets] = useState<UploadedSignatureAsset[]>([]);
  const [deletedAssets, setDeletedAssets] = useState<string[]>([]);
  const assets = [...initialData.assets, ...uploadedAssets.filter(asset => !initialData.assets.some(existing => existing.id === asset.id))]
    .filter(asset => !deletedAssets.includes(asset.id));
  const [customSize, setCustomSize] = useState(false);
  const [backgroundInfo, setBackgroundInfo] = useState<{ id: string; size?: { width: number; height: number }; error?: string }>();
  const { selectBackground, cancelSelection, selecting } = useBackgroundSelection({
    scene, onSceneChange: setScene, onMessage: setMessage,
    onApplied: (id, size) => { setBackgroundInfo({ id, size }); setCustomSize(true); setPreviewImage(undefined); },
  });
  const editorContext = `${companyId}-${type}-${selectedTemplateId}`;
  const contextRef = useRef(editorContext);
  useLayoutEffect(() => { contextRef.current = editorContext; }, [editorContext]);
  async function handleUploaded(asset: UploadedSignatureAsset) {
    setUploadedAssets(current => [asset, ...current.filter(existing => existing.id !== asset.id)]);
    if (asset.kind === "background" && contextRef.current === editorContext) await selectBackground(asset.id, asset.dimensions);
  }
  useEffect(() => {
    let active = true;
    if (!scene.backgroundAssetId) return;
    if (backgroundInfo?.id === scene.backgroundAssetId) return;
    const id = scene.backgroundAssetId;
    getBackgroundSizeAction(id).then(result => {
      if (active) setBackgroundInfo(result.ok ? { id, size: result.data } : { id, error: result.error });
    }).catch(() => {
      if (active) setBackgroundInfo({ id, error: "No se pudo verificar el tamaño del fondo. Vuelve a seleccionarlo." });
    });
    return () => { active = false; };
  }, [scene.backgroundAssetId, backgroundInfo]);
  const currentBackground = backgroundInfo?.id === scene.backgroundAssetId ? backgroundInfo : undefined;
  const backgroundIssue = !scene.backgroundAssetId ? "Selecciona un fondo."
    : !currentBackground ? "Verificando dimensiones del fondo…"
    : currentBackground.error ?? (currentBackground.size ? validateBackgroundSize(scene, currentBackground.size) : "No se pudo verificar el fondo.");
  const visibleTemplates = savedTemplates.filter(template => template.companyId === companyId && template.type === type);
  const field = scene.fields.find(entry => entry.id === selectedFieldId);
  const background = assets.find(asset => asset.id === scene.backgroundAssetId);
  const backgroundAssets = assets.filter(asset => asset.kind === "background");
  const fontAssets = assets.filter(asset => asset.kind === "font");
  const sampleCollaborator = initialData.collaborators[0];
  const previewValues = sampleCollaborator
    ? buildEditorPreviewValues(sampleCollaborator, initialData.companies.find(company => company.id === companyId)?.name ?? "")
    : {
        employeeNumber: "",
        fullName: "",
        position: "",
        department: "",
        email: "",
        phone: "",
        companyName: "",
      };
  const prerequisiteInput = {
    companyId,
    backgroundAssetId: scene.backgroundAssetId,
    fontAssetIds: fontAssets.map(asset => asset.id),
    collaboratorCount: initialData.collaborators.length,
    scene,
  };

  function selectTemplate(templateId: string) {
    const template = savedTemplates.find(item => item.id === templateId);
    if (!template) return;
    cancelSelection();
    setEditingPublished(undefined);
    setCustomSize(false);
    setSelectedTemplateId(template.id);
    setCompanyId(template.companyId);
    setType(template.type);
    setName(template.name);
    setScene(template.scene);
    setSelectedFieldId(template.scene.fields[0]?.id ?? "");
    setPreviewImage(undefined);
    setMessage(`Editando ${template.name}, versión ${template.version}.`);
  }
  function selectExisting(nextCompanyId: string, nextType: TemplateProduct) {
    cancelSelection();
    setEditingPublished(undefined);
    setCustomSize(false);
    const template = savedTemplates.find(item => item.companyId === nextCompanyId && item.type === nextType && item.status === "draft")
      ?? savedTemplates.find(item => item.companyId === nextCompanyId && item.type === nextType && item.status === "published");
    if (template) {
      selectTemplate(template.id);
      return;
    }
    setSelectedTemplateId("");
    setCompanyId(nextCompanyId);
    setType(nextType);
    setName("Plantilla corporativa");
    const nextScene = initialScene(nextType, scene.backgroundAssetId, field?.fontAssetId ?? fontAssets[0]?.id ?? "");
    setScene(nextScene);
    setSelectedFieldId(nextScene.fields[0]?.id ?? "");
  }
  function changeType(next: TemplateProduct) {
    selectExisting(companyId, next);
  }
  function updateField(patch: Partial<typeof field>) {
    setPreviewImage(undefined);
    setScene(current => ({ ...current, fields: current.fields.map(entry => entry.id === selectedFieldId ? { ...entry, ...patch } : entry) }));
  }
  async function saveDraft() {
    if (selecting) { setMessage("Espera a que termine la selección del fondo."); return undefined; }
    if (!name.trim() || name.trim().length > 200) {
      setMessage("Indica un nombre de plantilla de entre 1 y 200 caracteres.");
      return undefined;
    }
    const prerequisites = validateTemplateEditorPrerequisites(prerequisiteInput);
    if (!prerequisites.ok) { setMessage(prerequisites.message); return undefined; }
    if (backgroundIssue) { setMessage(backgroundIssue); return undefined; }
    const input: TemplateDraftInput = { companyId, type, name, scene };
    const result = await saveTemplateDraftAction(input);
    if (result.ok) {
      setSelectedTemplateId(result.data.id);
      setSavedTemplates(current => [
        {
          id: result.data.id, companyId, type, name: name.trim(), scene,
          version: result.data.version ?? 1, status: "draft",
        },
        ...current.filter(template => !(template.companyId === companyId && template.type === type && template.status === "draft")),
      ]);
      setMessage("Borrador guardado. Todavía no está publicado.");
      return result.data.id;
    }
    setMessage(result.error);
    return undefined;
  }
  function save() {
    start(async () => { await saveDraft(); });
  }
  function preview() {
    const collaborator = sampleCollaborator;
    if (!collaborator) { setMessage("Agrega un colaborador antes de previsualizar."); return; }
    start(async () => {
      const currentDraftId = await saveDraft();
      if (!currentDraftId) return;
      const result = await previewTemplateAction(currentDraftId, collaborator.id);
      if (result.ok) {
        setPreviewImage({ src: `data:image/png;base64,${result.data.png}`, width: result.data.width, height: result.data.height });
        setMessage("Vista previa generada con datos reales del directorio.");
      } else setMessage(result.error);
    });
  }
  function publish() {
    start(async () => {
      const currentDraftId = await saveDraft();
      if (!currentDraftId) return;
      const result = await publishTemplateAction(currentDraftId);
      if (!result.ok) { setMessage(result.error); return; }
      const published = result.data;
      setSavedTemplates(current => [
        { id: published.id, companyId: published.companyId, type: published.type, name: published.name, version: published.version, status: "published", scene: published.scene },
        ...current.map(template => template.companyId === published.companyId && template.type === published.type && template.status === "published"
          ? { ...template, status: "archived" as const } : template),
      ]);
      setSelectedTemplateId(published.id);
      setMessage(`Plantilla «${published.name}» publicada. Las generaciones anteriores se conservan.`);
    });
  }
  function removePublished(templateId: string) {
    start(async () => {
      const result = await deletePublishedTemplateAction(templateId);
      if (!result.ok) {
        setMessage(result.error);
        setConfirmDeleteId(undefined);
        return;
      }
      setSavedTemplates(current => current.filter(template => template.id !== templateId));
      if (selectedTemplateId === templateId) setSelectedTemplateId("");
      if (editingPublished?.id === templateId) setEditingPublished(undefined);
      setConfirmDeleteId(undefined);
      setMessage("Publicación eliminada. Los archivos generados se conservan.");
    });
  }
  function startEditingPublished(template: NonNullable<TemplateEditorData["templates"]>[number]) {
    cancelSelection();
    setCustomSize(false);
    setSelectedTemplateId(template.id);
    setCompanyId(template.companyId);
    setType(template.type);
    setName(template.name);
    setScene(template.scene);
    setSelectedFieldId(template.scene.fields[0]?.id ?? "");
    setPreviewImage(undefined);
    setEditingPublished({ id: template.id, name: template.name, scene: structuredClone(template.scene) });
    setMessage(`Editando publicación «${template.name}». Al actualizar se reemplaza la versión actual.`);
  }
  function cancelPublishedEdit() {
    if (!editingPublished) return;
    setName(editingPublished.name);
    setScene(editingPublished.scene);
    setSelectedFieldId(editingPublished.scene.fields[0]?.id ?? "");
    setPreviewImage(undefined);
    setEditingPublished(undefined);
    setMessage("Edición cancelada. Se restauró la publicación guardada.");
  }
  function updatePublished() {
    start(async () => {
      if (!editingPublished) return;
      if (!name.trim() || name.trim().length > 200) {
        setMessage("Indica un nombre de plantilla de entre 1 y 200 caracteres.");
        return;
      }
      const prerequisites = validateTemplateEditorPrerequisites(prerequisiteInput);
      if (!prerequisites.ok) { setMessage(prerequisites.message); return; }
      if (backgroundIssue) { setMessage(backgroundIssue); return; }
      const result = await updatePublishedTemplateAction(editingPublished.id, { companyId, type, name, scene });
      if (!result.ok) { setMessage(result.error); return; }
      const updated = result.data;
      setSavedTemplates(current => current.map(template => template.id === updated.id
        ? { ...template, name: updated.name, scene: updated.scene, version: updated.version, status: "published" }
        : template));
      setEditingPublished(undefined);
      setMessage("Publicación actualizada. Los archivos ya generados se conservan.");
    });
  }

  return <div className="flex min-w-0 flex-col gap-6">
    <header><p className="text-sm text-muted-foreground">Utilidades / Generador de firmas</p><h1 className="mt-2 font-heading text-3xl font-semibold">Plantillas</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Edita una escena corporativa y publícala por empresa. Guardar no genera ni envía archivos.</p></header>
    <SignatureSectionNav active="templates" />
	     <AssetUpload assets={assets} onUploaded={handleUploaded} selectedBackgroundId={scene.backgroundAssetId}
         onSelectBackground={id => { void selectBackground(id); }} selectionPending={pending}
         onDeleted={id => setDeletedAssets(current => [...current, id])} />
     <section aria-label="Constructor de la plantilla" className="min-w-0 rounded-2xl border border-border bg-card p-5 md:p-7">
       <h2 className="text-lg font-semibold">Editor visual</h2>
       <div className="mt-4 min-w-0 overflow-auto rounded-xl border border-border bg-muted/30 p-4" role="region" aria-label="Vista previa de la escena">
	         <SceneEditor scene={scene} selectedFieldId={selectedFieldId} onSceneChange={next => { setPreviewImage(undefined); setScene(next); }} onSelectField={setSelectedFieldId} backgroundUrl={background && !backgroundIssue ? `/api/utilities/signatures/assets/${background.id}` : undefined} values={previewValues} defaultFontAssetId={fontAssets[0]?.id} />
       </div>
       {previewImage ? <figure className="mt-4 rounded-xl border border-border bg-muted/30 p-3"><figcaption className="mb-2 text-sm font-medium">Resultado renderizado por servidor</figcaption><Image src={previewImage.src} width={previewImage.width} height={previewImage.height} unoptimized alt="Vista previa final de la plantilla" className="h-auto w-full max-w-full rounded-lg" /></figure> : null}
       <p aria-live="polite" className="mt-3 text-sm text-muted-foreground">{message || "La vista previa final se genera en el servidor con el renderer autorizado."}</p>
     </section>
     <section aria-label="Configuración de la plantilla" className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
      <div className="min-w-0 rounded-2xl border border-border bg-card p-5 md:p-7">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium">Empresa<Select value={companyId} onValueChange={value => value && selectExisting(value, type)}><SelectTrigger aria-label="Empresa"><SelectValue placeholder="Selecciona una empresa">{initialData.companies.find(company => company.id === companyId)?.name ?? "Selecciona una empresa"}</SelectValue></SelectTrigger><SelectContent>{initialData.companies.filter(c => c.active).map(company => <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>)}</SelectContent></Select></label>
	          <label className="grid gap-2 text-sm font-medium">Producto<Select value={type} onValueChange={value => value && changeType(value as TemplateProduct)}><SelectTrigger aria-label="Producto"><SelectValue>{type === "signature" ? "Firma" : "Perfil"}</SelectValue></SelectTrigger><SelectContent><SelectItem value="signature">Firma</SelectItem><SelectItem value="profile">Perfil</SelectItem></SelectContent></Select></label>
        </div>
        <TemplateSizeControls key={`${companyId}-${type}-${selectedTemplateId}-${scene.width}-${scene.height}-${customSize}`} scene={scene} product={type} disabled={pending || selecting} forceCustom={customSize}
          onChange={next => { setScene(next); setCustomSize(false); setPreviewImage(undefined); setMessage(""); }} />
        <div className="mt-4 grid gap-2">
          <label htmlFor="template-name" className="text-sm font-medium">Nombre de la plantilla (obligatorio)</label>
          <Input id="template-name" name="templateName" required maxLength={200} value={name} aria-describedby="template-name-help" disabled={pending} onChange={event => setName(event.target.value)} />
          <p id="template-name-help" className="text-xs text-muted-foreground">Este nombre identificará la publicación. Cambiar el borrador no renombra publicaciones anteriores.</p>
          <p className="break-words text-sm">Se publicará como: <strong>{name.trim() || "Indica un nombre"}</strong></p>
        </div>
        <label className="mt-4 grid gap-2 text-sm font-medium">Fondo de la plantilla
          <Select value={scene.backgroundAssetId} disabled={pending} onValueChange={value => { if (value) void selectBackground(value); }}>
            <SelectTrigger aria-label="Fondo de la plantilla"><SelectValue placeholder="Selecciona un fondo">{backgroundAssets.find(asset => asset.id === scene.backgroundAssetId)?.filename ?? "Selecciona un fondo"}</SelectValue></SelectTrigger>
            <SelectContent>{backgroundAssets.map(asset => <SelectItem key={asset.id} value={asset.id}>{asset.filename}</SelectItem>)}</SelectContent>
          </Select>
        </label>
        <p role="status" className="mt-2 text-sm text-muted-foreground">{backgroundIssue ?? `Fondo verificado: ${scene.width} × ${scene.height} px.`}</p>
        <section aria-label="Plantillas guardadas" className="mt-6 grid gap-3 rounded-xl border border-border bg-muted/20 p-4">
          <div>
            <h2 className="text-sm font-medium">Plantillas guardadas</h2>
            <p className="text-xs text-muted-foreground">Solo de la empresa y producto seleccionados. El borrador es editable; cada publicación conserva su nombre.</p>
          </div>
          <div className="grid gap-2">
            {visibleTemplates.filter(template => template.status !== "archived").map(template => (
              <div key={template.id} className="flex flex-wrap items-center gap-2">
                <Button type="button" disabled={pending} variant={template.id === selectedTemplateId ? "default" : "outline"} className="h-auto min-h-12 min-w-0 flex-1 flex-wrap justify-between gap-2 py-3 text-left whitespace-normal" aria-pressed={template.id === selectedTemplateId} onClick={() => selectTemplate(template.id)}>
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">{template.name} · v{template.version}</span>
                  <span className="shrink-0 text-xs"> · {template.status === "published" ? "Publicada" : "Borrador"}</span>
                </Button>
                {template.status === "published" ? (
                  confirmDeleteId === template.id
                    ? <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted-foreground">¿Eliminar publicación?</span>
                      <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={() => removePublished(template.id)}>{pending ? "Eliminando…" : "Confirmar"}</Button>
                      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setConfirmDeleteId(undefined)}>Cancelar</Button>
                    </div>
                    : <div className="flex flex-wrap items-center gap-2">
                      <Button type="button" size="sm" variant="outline" disabled={pending || editingPublished?.id === template.id} aria-pressed={editingPublished?.id === template.id} onClick={() => startEditingPublished(template)}>{editingPublished?.id === template.id ? "Editando" : "Editar"}</Button>
                      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setConfirmDeleteId(template.id)}>Eliminar</Button>
                    </div>
                ) : null}
              </div>
            ))}
            {!visibleTemplates.some(template => template.status !== "archived") ? <p className="text-sm text-muted-foreground">Todavía no hay plantillas guardadas.</p> : null}
          </div>
          {visibleTemplates.some(template => template.status === "archived") ? (
            <details>
              <summary className="cursor-pointer text-xs text-muted-foreground">Versiones archivadas ({visibleTemplates.filter(template => template.status === "archived").length})</summary>
              <div className="mt-2 grid gap-2">
                {visibleTemplates.filter(template => template.status === "archived").map(template => (
                  <Button key={template.id} type="button" disabled={pending} variant="ghost" className="h-auto min-h-12 justify-start py-3 text-left text-xs whitespace-normal break-words [overflow-wrap:anywhere]" onClick={() => selectTemplate(template.id)}>{template.name} · v{template.version} · Archivada</Button>
                ))}
              </div>
            </details>
          ) : null}
        </section>
      </div>
       <aside className="rounded-2xl border border-border bg-card p-5 md:p-7"><h2 className="text-lg font-semibold">Campo seleccionado</h2><div className="mt-4 flex flex-wrap gap-2">{scene.fields.map(entry => <Button key={entry.id} type="button" variant={entry.id === selectedFieldId ? "default" : "outline"} onClick={() => setSelectedFieldId(entry.id)}>{fields.find(item => item.key === entry.key)?.label ?? entry.key}</Button>)}</div>{field ? <div className="mt-4 grid gap-4"><Select value={field.key} onValueChange={value => updateField({ key: value as typeof field.key })}><SelectTrigger aria-label="Campo"><SelectValue /></SelectTrigger><SelectContent>{fields.filter(item => item.key === field.key || !scene.fields.some(entry => entry.key === item.key)).map(item => <SelectItem key={item.key} value={item.key}>{item.label}</SelectItem>)}</SelectContent></Select><div className="grid grid-cols-2 gap-3">{(["width", "height", "fontSize"] as const).map(key => <label key={key} className="grid gap-1 text-sm"> {key}<Input type="number" min={0} value={field[key]} onChange={event => updateField({ [key]: Number(event.target.value) })} /></label>)}</div><label className="grid gap-1 text-sm">Fuente<Select value={field.fontAssetId} onValueChange={value => value && updateField({ fontAssetId: value })}><SelectTrigger aria-label="Fuente"><SelectValue placeholder="Selecciona una fuente" /></SelectTrigger><SelectContent>{fontAssets.map(asset => <SelectItem key={asset.id} value={asset.id}>{asset.filename}</SelectItem>)}</SelectContent></Select></label><FieldColorPicker value={field.color} onChange={color => updateField({ color })} disabled={pending} /></div> : <p className="mt-3 text-sm text-muted-foreground">Agrega un campo para editarlo.</p>}<div className="mt-6 flex flex-wrap gap-2">{editingPublished ? <><Button type="button" disabled={pending} onClick={updatePublished}>{pending ? "Actualizando…" : "Actualizar publicación"}</Button><Button type="button" variant="outline" disabled={pending} onClick={cancelPublishedEdit}>Cancelar edición</Button></> : <><Button type="button" disabled={pending} onClick={save}>Guardar borrador</Button><Button type="button" variant="outline" disabled={pending} onClick={preview}>Previsualizar</Button><Button type="button" variant="outline" disabled={pending} onClick={publish}>Publicar</Button></>}</div><p className="mt-4 text-xs text-muted-foreground">La carga productiva de nuevas fuentes queda pendiente de aislamiento del proceso de renderizado.</p></aside>
    </section>
  </div>;
}
