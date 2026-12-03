"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  addTextField,
  availableFieldKeys,
  canvasPoint,
  moveTextField,
  removeTextField,
  resizeTextField,
  findOverflowingFields,
} from "@/modules/signatures/client";
import type { FieldKey, TemplateScene, TextField } from "@/modules/signatures/client";

const fieldLabels: Record<FieldKey, string> = {
  fullName: "Nombre completo",
  employeeNumber: "Número de empleado",
  email: "Correo",
  position: "Puesto",
  department: "Área",
  phone: "Teléfono",
  companyName: "Empresa",
};

type Interaction = {
  pointerId: number;
  fieldId: string;
  mode: "move" | "left" | "top" | "right" | "bottom" | "bottomRight";
  point: { x: number; y: number };
  field: TextField;
};

export function SceneEditor({
  scene,
  selectedFieldId,
  onSceneChange,
  onSelectField,
  backgroundUrl,
  values,
  defaultFontAssetId,
}: {
  scene: TemplateScene;
  selectedFieldId?: string;
  onSceneChange: (scene: TemplateScene) => void;
  onSelectField: (fieldId: string) => void;
  backgroundUrl?: string;
  values: Record<FieldKey, string>;
  defaultFontAssetId?: string;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const fieldRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const interaction = useRef<Interaction | undefined>(undefined);
  const loadedFontIds = useRef(new Set<string>());
  const [, setFontVersion] = useState(0);
  const available = availableFieldKeys(scene.fields);
  const canMeasureCanvas = typeof window !== "undefined" && !window.navigator.userAgent.toLowerCase().includes("jsdom");
  const overflowingFields = !canMeasureCanvas ? [] : (() => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    return findOverflowingFields(scene, values, (value, field) => {
      if (!context) return value.length * field.fontSize;
      context.font = `${field.fontSize}px "signature-editor-${field.fontAssetId}"`;
      return context.measureText(value).width;
    });
  })();

  useEffect(() => {
    let cancelled = false;
    const fontIds = [...new Set(scene.fields.map(field => field.fontAssetId).filter(Boolean))];
    if (typeof FontFace === "undefined") return;
    Promise.all(fontIds.map(async fontAssetId => {
      if (loadedFontIds.current.has(fontAssetId)) return fontAssetId;
      const font = new FontFace(`signature-editor-${fontAssetId}`, `url(/api/utilities/signatures/assets/${fontAssetId})`);
      await font.load();
      document.fonts.add(font);
      return fontAssetId;
    })).then(ids => {
      if (!cancelled) {
        ids.forEach(id => loadedFontIds.current.add(id));
        setFontVersion(version => version + 1);
      }
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [scene.fields]);

  function pointFor(clientX: number, clientY: number) {
    const rect = canvasRef.current?.getBoundingClientRect();
    return rect ? canvasPoint({ clientX, clientY }, rect, scene) : { x: 0, y: 0 };
  }

  function beginInteraction(event: React.PointerEvent<HTMLDivElement>, field: TextField, mode: Interaction["mode"]) {
    const start = pointFor(event.clientX, event.clientY);
    interaction.current = {
      pointerId: event.pointerId,
      fieldId: field.id,
      mode,
      point: start,
      field,
    };
    onSelectField(field.id);
    fieldRefs.current[field.id]?.setPointerCapture(event.pointerId);
  }

  function continueInteraction(event: React.PointerEvent<HTMLDivElement>, field: TextField) {
    const current = interaction.current;
    if (!current || current.pointerId !== event.pointerId || current.fieldId !== field.id) return;
    const point = pointFor(event.clientX, event.clientY);
    const delta = { x: point.x - current.point.x, y: point.y - current.point.y };
    const next = current.mode === "move"
      ? moveTextField(current.field, delta, scene)
      : resizeTextField(current.field, current.mode, delta, scene);
    onSceneChange({ ...scene, fields: scene.fields.map(entry => entry.id === field.id ? next : entry) });
  }

  function finishInteraction(event: React.PointerEvent<HTMLDivElement>) {
    if (interaction.current?.pointerId === event.pointerId) interaction.current = undefined;
  }

  function moveWithKeyboard(event: React.KeyboardEvent<HTMLDivElement>, field: TextField) {
    const amount = event.shiftKey ? 10 : 1;
    const delta = {
      x: event.key === "ArrowRight" ? amount : event.key === "ArrowLeft" ? -amount : 0,
      y: event.key === "ArrowDown" ? amount : event.key === "ArrowUp" ? -amount : 0,
    };
    if (!delta.x && !delta.y) return;
    event.preventDefault();
    onSceneChange({ ...scene, fields: scene.fields.map(entry => entry.id === field.id ? moveTextField(field, delta, scene) : entry) });
  }

  return (
    <div className="space-y-3">
      <div
        ref={canvasRef}
        className="relative mx-auto w-full max-w-full overflow-hidden rounded-lg bg-slate-900"
        style={{ aspectRatio: `${scene.width} / ${scene.height}`, containerType: "inline-size", backgroundImage: backgroundUrl ? `url(${backgroundUrl})` : undefined, backgroundSize: "cover", backgroundPosition: "center" }}
        role="group"
        aria-label="Editor visual de la escena"
      >
        {scene.fields.map(field => {
          const selected = field.id === selectedFieldId;
           const label = fieldLabels[field.key];
           const value = values[field.key] || "—";
           const overflowing = overflowingFields.includes(field.id);
           const fontFamily = field.fontAssetId ? `"signature-editor-${field.fontAssetId}"` : undefined;
          const style = {
            left: `${(field.x / scene.width) * 100}%`,
            top: `${(field.y / scene.height) * 100}%`,
            width: `${(field.width / scene.width) * 100}%`,
            height: `${(field.height / scene.height) * 100}%`,
            color: field.color,
            fontSize: `${(field.fontSize / scene.width) * 100}cqw`,
            lineHeight: 1,
            fontSizeAdjust: "from-font",
          };
          return (
            <div
              key={field.id}
              ref={element => { fieldRefs.current[field.id] = element; }}
              role="button"
              tabIndex={0}
              aria-label={`Campo de ${label}: ${value}`}
              title={overflowing ? "El texto desborda este campo." : undefined}
              className={`absolute cursor-move select-none overflow-hidden whitespace-nowrap border p-0 text-left ${overflowing ? "border-destructive bg-destructive/20" : selected ? "border-primary bg-primary/30 ring-2 ring-primary/50" : "border-white/60 bg-black/20"}`}
              style={{ ...style, touchAction: "none", fontFamily }}
              onClick={() => onSelectField(field.id)}
              onPointerDown={event => beginInteraction(event, field, "move")}
              onPointerMove={event => continueInteraction(event, field)}
              onPointerUp={finishInteraction}
              onPointerCancel={finishInteraction}
              onKeyDown={event => moveWithKeyboard(event, field)}
            >
              <span className="inline-flex max-w-full items-center gap-1">
                <span className="truncate">{value}</span>
                {overflowing ? <span aria-label="Texto desbordado" role="img">⚠</span> : null}
              </span>
              {selected && (
                <>
                  <span className="absolute -right-1 -bottom-1 size-3 cursor-se-resize rounded-sm border border-primary bg-background" aria-hidden="true" onPointerDown={event => { event.stopPropagation(); beginInteraction(event as unknown as React.PointerEvent<HTMLDivElement>, field, "bottomRight"); }} />
                  <span className="sr-only">Usa las flechas para mover este campo.</span>
                </>
              )}
            </div>
          );
        })}
      </div>
      <details className="rounded-lg border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">Agregar campo</summary>
        <div className="mt-3 flex flex-wrap gap-2">
          {available.length ? available.map(key => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const next = addTextField(scene, key, {
                  fontAssetId: scene.fields.find(field => field.fontAssetId)?.fontAssetId ?? defaultFontAssetId ?? "",
                  x: 24,
                  y: Math.min(24 + scene.fields.length * 24, scene.height - 22),
                });
                onSceneChange(next);
                onSelectField(key);
              }}
            >
              {fieldLabels[key]}
            </Button>
          )) : <p className="text-sm text-muted-foreground">Todos los campos disponibles ya están en la escena.</p>}
        </div>
      </details>
      {selectedFieldId && scene.fields.some(field => field.id === selectedFieldId) && (
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => {
            onSceneChange(removeTextField(scene, selectedFieldId));
            onSelectField(scene.fields.find(field => field.id !== selectedFieldId)?.id ?? "");
          }}
        >
          Eliminar campo seleccionado
        </Button>
      )}
    </div>
  );
}
