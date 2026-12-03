"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { CompanyBadge } from "../company-badge";

export function CompanyColorPicker({ value, onChange, name, disabled = false }: {
  value: string | null;
  onChange: (color: string | null) => void;
  name: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-2">
      <label htmlFor={id} className="text-sm font-medium">Color identificador (opcional)</label>
      <input type="hidden" name="color" value={value ?? ""} />
      <div className="flex flex-wrap items-center gap-3">
        <input id={id} type="color" value={value ?? "#E65313"} disabled={disabled}
          onChange={event => onChange(event.target.value.toUpperCase())}
          aria-describedby={`${id}-help`}
          className="h-11 w-14 cursor-pointer rounded-lg border border-input bg-transparent p-1 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50" />
        <Button type="button" variant="outline" disabled={disabled} aria-pressed={!value} onClick={() => onChange(null)}>Sin color</Button>
        <span className="text-xs text-muted-foreground">{value ?? "Estilo neutro"}</span>
      </div>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">El color identifica la empresa en los badges de colaboradores.</p>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Vista previa:</span>
        <CompanyBadge company={{ id: "preview", name: name.trim() || "Nombre de la empresa", color: value }} active />
      </div>
    </div>
  );
}
