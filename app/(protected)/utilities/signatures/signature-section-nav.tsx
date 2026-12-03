import Link from "next/link";
import { Badge } from "@/components/ui/badge";

const sections = [
  { href: "/utilities/signatures/requests", label: "Solicitudes", key: "requests" },
  { href: "/utilities/signatures/templates", label: "Plantillas", key: "templates" },
  { href: "/utilities/signatures/generation", label: "Generaciones", key: "generation" },
  { href: "/utilities/signatures/history", label: "Historial", key: "history" },
  { href: "/utilities/signatures/settings", label: "Configuración", key: "settings" },
] as const;

export function SignatureSectionNav({ active }: { active: "collaborators" | "requests" | "templates" | "generation" | "history" | "settings" }) {
  return <nav aria-label="Secciones del generador" className="flex flex-wrap gap-2 border-b border-border pb-4">
    {active === "collaborators"
      ? <Badge aria-current="page">Colaboradores</Badge>
      : <Link href="/utilities/signatures/collaborators" className="rounded-lg px-3 py-1 text-sm text-muted-foreground hover:text-foreground">Colaboradores</Link>}
    {sections.map(section => section.key === active
      ? <Badge key={section.key} aria-current="page">{section.label}</Badge>
      : <Link key={section.key} href={section.href} className="rounded-lg px-3 py-1 text-sm text-muted-foreground hover:text-foreground">{section.label}</Link>)}
  </nav>;
}
