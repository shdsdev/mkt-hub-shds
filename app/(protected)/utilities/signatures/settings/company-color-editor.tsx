"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Company } from "@/modules/signatures";
import { CompanyColorPicker } from "./company-color-picker";
import { updateCompanyColorSettingsAction, type DirectoryActionState } from "./actions";

export function CompanyColorEditor({ company, onSaved }: { company: Company; onSaved: (company: Company) => void }) {
  const [color, setColor] = useState(company.color ?? null);
  const [state, action, pending] = useActionState(async (previous: DirectoryActionState, formData: FormData) => {
    const result = await updateCompanyColorSettingsAction(previous, formData);
    if (result.company) onSaved(result.company);
    return result;
  }, {});
  return (
    <form action={action} aria-label={`Color de ${company.name}`} className="mt-3 grid gap-3">
      <input type="hidden" name="companyId" value={company.id} />
      <CompanyColorPicker name={company.name} value={color} onChange={setColor} disabled={pending} />
      <Button type="submit" variant="outline" disabled={pending} className="justify-self-start">{pending ? "Guardando…" : "Guardar color"}</Button>
      {!pending && state.ok && color === (state.company?.color ?? null) ? <p role="status" className="text-sm text-muted-foreground">Color guardado.</p> : null}
      {state.error ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}
    </form>
  );
}
