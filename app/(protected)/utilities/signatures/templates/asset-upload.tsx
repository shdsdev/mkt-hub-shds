"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { TemplateEditorData, UploadedSignatureAsset } from "@/modules/signatures";
import { uploadSignatureAssetAction } from "./asset-actions";
import { AssetList } from "./asset-list";

export function AssetUpload({ assets, onUploaded, selectedBackgroundId, onSelectBackground, selectionPending, onDeleted }: {
  assets: TemplateEditorData["assets"];
  onUploaded?: (asset: UploadedSignatureAsset) => void | Promise<void>;
  selectedBackgroundId?: string;
  onSelectBackground?: (assetId: string) => void;
  selectionPending?: boolean;
  onDeleted?: (assetId: string) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await uploadSignatureAssetAction(formData);
      setMessage(result.ok ? `Archivo cargado: ${result.asset.filename}` : result.error);
      if (result.ok) {
        formRef.current?.reset();
        await onUploaded?.(result.asset);
        router.refresh();
      }
    });
  }

  return <section aria-labelledby="signature-assets-heading" className="rounded-2xl border border-border bg-card p-5 md:p-7">
    <h2 id="signature-assets-heading" className="text-lg font-semibold">Assets locales</h2>
    <p className="mt-1 text-sm text-muted-foreground">Carga fondos y fuentes privadas para probar el flujo completo en local.</p>
    <p className="mt-2 text-xs text-muted-foreground">PNG/JPEG para fondos, TTF/OTF para fuentes. El tipo se detecta automáticamente por su contenido.</p>
    <form ref={formRef} action={submit} className="mt-4 grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <label className="grid gap-2 text-sm font-medium">Archivo
        <input name="file" type="file" required disabled={pending || selectionPending} accept="image/png,image/jpeg,.png,.jpg,.jpeg,.ttf,.otf" className="block h-10 min-w-0 w-full rounded-md border border-input bg-background px-3 py-2 text-sm file:mr-3 file:border-0 file:bg-transparent file:text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50" />
      </label>
      <Button type="submit" disabled={pending || selectionPending}>{pending ? "Cargando…" : "Cargar asset"}</Button>
    </form>
    <p role="status" aria-live="polite" className="mt-3 text-sm text-muted-foreground">{message || "Los archivos se validan por contenido, tamaño y tipo antes de guardarse."}</p>
    <AssetList assets={assets} selectedBackgroundId={selectedBackgroundId} onSelectBackground={onSelectBackground} selectionPending={pending || selectionPending} onDeleted={onDeleted} />
  </section>;
}
