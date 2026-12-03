import { Badge } from "@/components/ui/badge";
import { getCompanyBadgeStyle } from "@/modules/signatures/client";
import type { Company } from "@/modules/signatures";

export function CompanyBadge({ company, active }: {
  company: Pick<Company, "id" | "name" | "color">;
  active?: boolean;
}) {
  return (
    <Badge data-company-id={company.id} variant={active === false ? "outline" : "secondary"}
      style={getCompanyBadgeStyle(company.color)}
      className="h-auto max-w-full shrink whitespace-normal break-words forced-colors:border-[CanvasText]">
      {company.name}{active === undefined ? null : ` · ${active ? "Activo" : "Inactivo"}`}
    </Badge>
  );
}
