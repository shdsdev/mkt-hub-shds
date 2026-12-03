"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TemplateEditorData } from "@/modules/signatures";
import { deleteSignatureAssetAction } from "./asset-actions";
import { BackgroundAssetCard } from "./background-asset-card";

const labels = { background: "Fondos", font: "Fuentes" } as const;

export function AssetList({ assets, selectedBackgroundId, onSelectBackground, selectionPending = false, onDeleted }: {
  assets: TemplateEditorData["assets"];
  selectedBackgroundId?: string;
  onSelectBackground?: (assetId: string) => void;
  selectionPending?: boolean;
  onDeleted?: (assetId: string) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function remove(asset: TemplateEditorData["assets"][number]) {
    if (!window.confirm(`¿Eliminar "${asset.filename}"? Esta acción borra el archivo privado si no está usado.`)) return;
    startTransition(async () => {
      const result = await deleteSignatureAssetAction(asset.id);
      setMessage(result.ok ? `Asset eliminado: ${asset.filename}` : result.error);
      if (result.ok) { onDeleted?.(asset.id); router.refresh(); }
    });
  }

  return (
    <details open className="mt-5 border-t border-border pt-4">
      <summary className="cursor-pointer text-sm font-semibold">Assets disponibles</summary>
      <div className="mt-3 grid gap-3">
        {(["background", "font"] as const).map(kind => {
          const group = assets.filter(asset => asset.kind === kind);
          return (
            <details key={kind} open className="rounded-lg border border-border">
              <summary className="flex cursor-pointer list-inside items-center justify-between px-3 py-2 text-sm font-medium">
                <span>{labels[kind]} <span className="text-muted-foreground">({group.length})</span></span>
              </summary>
              {group.length ? <ul aria-label={labels[kind]} className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,180px),1fr))] gap-2 border-t border-border p-2">
                {group.map(asset => {
                  const deleteButton = <Button type="button" variant="ghost" size="icon-xs" disabled={pending || selectionPending} aria-label={`Eliminar ${asset.filename}`} onClick={() => remove(asset)}><X aria-hidden="true" /></Button>;
                  return kind === "background"
                    ? <BackgroundAssetCard key={asset.id} asset={asset} selected={asset.id === selectedBackgroundId} disabled={pending || selectionPending} onSelect={onSelectBackground} deleteButton={deleteButton} />
                    : <li key={asset.id} className="flex min-w-0 items-start justify-between gap-2 rounded-lg border border-border p-2">
                      <div className="min-w-0"><p className="break-words text-sm font-medium [overflow-wrap:anywhere]">{asset.filename}</p><p className="mt-1 text-xs text-muted-foreground">Fuente · {asset.mime === "font/otf" ? "OTF" : "TTF"}</p></div>
                      {deleteButton}
                    </li>;
                })}
              </ul> : <p className="border-t border-border px-3 py-3 text-sm text-muted-foreground">Todavía no hay {kind === "background" ? "fondos" : "fuentes"} cargados.</p>}
            </details>
          );
        })}
      </div>
      <p role="status" aria-live="polite" className="mt-3 text-sm text-muted-foreground">{message || "Los assets usados por plantillas no se pueden eliminar."}</p>
    </details>
  );
}
