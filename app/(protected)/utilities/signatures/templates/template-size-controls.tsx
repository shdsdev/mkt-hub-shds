"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resizeTemplateCanvas, templateSizePresets } from "@/modules/signatures/client";
import type { TemplateProduct, TemplateScene } from "@/modules/signatures";

export function TemplateSizeControls({ scene, product, onChange, disabled = false, forceCustom = false }: {
  scene: TemplateScene; product: TemplateProduct; onChange: (scene: TemplateScene) => void; disabled?: boolean; forceCustom?: boolean;
}) {
  const id = useId();
  const presets = templateSizePresets[product];
  const matchesPreset = presets.some(size => size.width === scene.width && size.height === scene.height);
  const [custom, setCustom] = useState(forceCustom || !matchesPreset);
  const [width, setWidth] = useState(String(scene.width));
  const [height, setHeight] = useState(String(scene.height));
  const [error, setError] = useState("");
  function apply(nextWidth: number, nextHeight: number) {
    const result = resizeTemplateCanvas(scene, nextWidth, nextHeight);
    if (!result.ok) { setError(result.message); return; }
    setError("");
    onChange(result.scene);
  }
  return <fieldset disabled={disabled} className="mt-5 min-w-0 space-y-3">
    <legend className="text-sm font-medium">Tamaño de salida</legend>
    <p id={`${id}-hint`} className="text-xs text-muted-foreground">Píxeles del archivo exportado, no del zoom del editor. De 1 a 4096 px por lado; los campos no se escalan.</p>
    <div className="flex flex-wrap gap-2">
      {presets.map(size => <Button key={`${size.width}-${size.height}`} type="button" variant={!custom && scene.width === size.width && scene.height === size.height ? "default" : "outline"}
        aria-pressed={!custom && scene.width === size.width && scene.height === size.height}
        onClick={() => { setCustom(false); apply(size.width, size.height); }}>{size.width} × {size.height}</Button>)}
      <Button type="button" variant={custom ? "default" : "outline"} aria-pressed={custom}
        onClick={() => { setCustom(true); setWidth(String(scene.width)); setHeight(String(scene.height)); setError(""); }}>Personalizado</Button>
    </div>
    {custom ? <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {([{ label: "Ancho (px)", value: width, set: setWidth }, { label: "Alto (px)", value: height, set: setHeight }]).map((input, index) =>
        <label key={input.label} className="grid min-w-0 gap-2 text-sm" htmlFor={`${id}-${index}`}>{input.label}
          <Input id={`${id}-${index}`} name={index ? "canvasHeight" : "canvasWidth"} type="number" min={1} max={4096} step={1} required
            value={input.value} aria-invalid={!!error} aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
            onChange={event => { input.set(event.target.value); setError(""); }} />
        </label>)}
      <Button type="button" variant="outline" className="justify-self-start sm:col-span-2" onClick={() => apply(Number(width), Number(height))}>Aplicar medidas</Button>
    </div> : null}
    {error ? <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{error}</p> : null}
    <p role="status" className="text-sm">Lienzo actual: <strong>{scene.width} × {scene.height} px</strong></p>
  </fieldset>;
}
