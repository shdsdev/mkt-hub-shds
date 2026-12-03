"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Check, ImageOff } from "lucide-react";
import type { TemplateEditorData } from "@/modules/signatures";
import { getBackgroundSizeAction } from "./actions";

export function BackgroundAssetCard({ asset, selected, disabled, onSelect, deleteButton }: {
  asset: TemplateEditorData["assets"][number];
  selected: boolean;
  disabled: boolean;
  onSelect?: (id: string) => void;
  deleteButton: React.ReactNode;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const [dimensions, setDimensions] = useState<string>();
  useEffect(() => {
    let active = true;
    getBackgroundSizeAction(asset.id).then(result => {
      if (active) setDimensions(result.ok ? `${result.data.width} × ${result.data.height} px` : "Dimensiones no disponibles");
    }).catch(() => { if (active) setDimensions("Dimensiones no disponibles"); });
    return () => { active = false; };
  }, [asset.id]);
  return <li className={`relative flex min-w-0 flex-col gap-2 rounded-lg border p-2 ${selected ? "border-primary bg-primary/5" : "border-border"}`}>
    <button type="button" disabled={disabled} aria-label={`Seleccionar fondo ${asset.filename}`} aria-pressed={selected}
      onClick={() => onSelect?.(asset.id)} className="relative block aspect-[16/9] w-full rounded-md bg-muted/40 text-left focus-visible:outline-2 focus-visible:outline-ring">
      {imageFailed ? <span className="flex flex-col items-center gap-2 p-3 text-center text-sm text-muted-foreground"><ImageOff aria-hidden="true" className="size-6" />Miniatura no disponible</span>
        : <Image src={`/api/utilities/signatures/assets/${asset.id}`} fill unoptimized loading="lazy" sizes="(max-width: 640px) 100vw, 280px"
          alt={`Vista previa de ${asset.filename}`} className="object-contain p-2" onError={() => setImageFailed(true)} />}
      {selected ? <span aria-label="Fondo seleccionado" className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm"><Check aria-hidden="true" className="size-4" /></span> : null}
    </button>
    <div className="flex min-w-0 items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="truncate text-xs font-medium" title={asset.filename}>{asset.filename}</p>
        <p className="text-[11px] text-muted-foreground">{dimensions ?? "Leyendo dimensiones…"}</p>
      </div>
      {deleteButton}
    </div>
  </li>;
}
