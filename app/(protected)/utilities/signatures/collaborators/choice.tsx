"use client";
import { useId } from "react";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
export function Choice({ label, value, onChange, options, disabled = false, portalContainer }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[]; disabled?: boolean; portalContainer?: HTMLElement | null }) {
  const id = useId();
  const emptyValue = "__empty__";
  const selectOptions = options.map(option => ({ ...option, value: option.value || emptyValue }));
  return <div className="flex min-w-0 flex-col gap-2"><label id={`${id}-label`} htmlFor={id} className="text-sm font-medium">{label}</label><Select items={selectOptions} value={value || emptyValue} onValueChange={v => onChange(!v || v === emptyValue ? "" : v)} disabled={disabled}><SelectTrigger id={id} aria-labelledby={`${id}-label`} className="min-h-12 w-full min-w-0"><SelectValue /></SelectTrigger><SelectContent container={portalContainer}><SelectGroup>{selectOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectGroup></SelectContent></Select></div>;
}
