"use client";

import { useId } from "react";

export function FieldColorPicker({ value, onChange, disabled = false }: {
  value: string;
  onChange: (color: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const color = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#FFFFFF";
  return <div className="grid gap-2">
    <label htmlFor={id} className="text-sm font-medium">Color del texto</label>
    <div className="flex flex-wrap items-center gap-3">
      <input
        id={id}
        type="color"
        value={color}
        disabled={disabled}
        aria-label="Color del texto"
        onChange={event => onChange(event.target.value.toUpperCase())}
        className="h-9 w-14 cursor-pointer rounded-lg border border-input bg-transparent p-1 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
      />
      <output htmlFor={id} className="rounded-md border border-border bg-background/40 px-2 py-1 font-mono text-xs">
        {color.toUpperCase()}
      </output>
    </div>
  </div>;
}
