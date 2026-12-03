"use client";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type EmailDomainFieldProps = {
  label: string;
  value: string;
  domains: string[];
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
};

function normalizeDomain(domain: string): string {
  return domain.trim().replace(/^@/, "");
}

function splitEmail(value: string): { localPart: string; domain: string } {
  const atIndex = value.lastIndexOf("@");
  if (atIndex < 0) return { localPart: value, domain: "" };
  return { localPart: value.slice(0, atIndex), domain: value.slice(atIndex + 1) };
}

export function EmailDomainField({
  label,
  value,
  domains,
  onChange,
  required,
  disabled,
  placeholder = "usuario antes del @",
}: EmailDomainFieldProps) {
  const normalizedDomains = domains.map(normalizeDomain).filter(Boolean);
  const { localPart, domain: valueDomain } = splitEmail(value);
  const domain = valueDomain || normalizedDomains[0] || "";
  const emit = (nextLocalPart: string, nextDomain: string) =>
    onChange(nextDomain ? `${nextLocalPart}@${nextDomain}` : nextLocalPart);

  if (normalizedDomains.length === 0) {
    return (
      <label className="grid gap-2 text-sm font-medium">
        {label}
        <Input
          type="email"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete="email"
          placeholder={placeholder}
          required={required}
          disabled={disabled}
        />
      </label>
    );
  }

  return (
    <div className="grid gap-2 text-sm font-medium">
      <span>{label}</span>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Input
          type="text"
          value={localPart}
          onChange={(event) => {
            const nextValue = event.target.value;
            const split = splitEmail(nextValue);
            emit(split.localPart, split.domain || domain);
          }}
          autoComplete="email"
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          aria-label={`${label}: usuario`}
        />
        <Select value={domain} onValueChange={(nextDomain) => nextDomain && emit(localPart, nextDomain)} disabled={disabled}>
          <SelectTrigger aria-label={`${label}: dominio`} className="w-full sm:w-56">
            <SelectValue placeholder="Selecciona un dominio" />
          </SelectTrigger>
          <SelectContent>
            {normalizedDomains.map((item) => (
              <SelectItem key={item} value={item}>
                @{item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
