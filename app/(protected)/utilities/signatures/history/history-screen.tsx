import { Badge } from "@/components/ui/badge";
import type { GenerationHistoryRow } from "@/modules/signatures";
import { SignatureSectionNav } from "../signature-section-nav";

const statusLabels: Record<string, string> = {
  pending: "Pendiente",
  processing: "Procesando",
  completed: "Completada",
  failed: "Con errores",
  cancelled: "Cancelada",
  held: "En espera",
};

export function HistoryScreen({ initialData }: { initialData: GenerationHistoryRow[] }) {
  return <div className="flex min-w-0 flex-col gap-6">
    <header><p className="text-sm text-muted-foreground">Utilidades / Generador de firmas</p><h1 className="font-heading text-3xl font-semibold tracking-tight">Historial</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Cada generación conserva los datos y versiones de plantilla con los que fue creada.</p></header>
     <SignatureSectionNav active="history" />
    {!initialData.length ? <section className="rounded-2xl border border-border bg-card p-8 text-center"><h2 className="font-semibold">No hay generaciones</h2><p className="mt-2 text-sm text-muted-foreground">Las generaciones confirmadas aparecerán aquí.</p></section> :
      <section className="min-w-0 rounded-2xl border border-border bg-card p-4 md:p-6"><div tabIndex={0} role="region" aria-label="Historial de generaciones desplazable" className="max-w-full overflow-x-auto rounded-xl border border-border"><table className="w-full min-w-[760px] text-left text-sm"><caption className="sr-only">Historial de generaciones de firmas</caption><thead className="bg-muted/50"><tr><th scope="col" className="p-4">Empresa</th><th scope="col" className="p-4">Estado</th><th scope="col" className="p-4">Colaboradores</th><th scope="col" className="p-4">Archivos</th><th scope="col" className="p-4">Entrega</th><th scope="col" className="p-4">Fecha</th><th scope="col" className="p-4">Detalle</th></tr></thead><tbody>{initialData.map(job => <tr key={job.id} className="border-t border-border"><th scope="row" className="p-4 font-medium">{job.companyName}</th><td className="p-4"><Badge variant={job.generationStatus === "failed" ? "destructive" : "secondary"}>{statusLabels[job.generationStatus] ?? job.generationStatus}</Badge></td><td className="p-4">{job.collaboratorCount}</td><td className="p-4">{job.artifactCount}</td><td className="p-4">{job.deliveryLabel}</td><td className="p-4 whitespace-nowrap">{job.createdAt.toLocaleString("es-MX")}</td><td className="p-4"><a className="font-medium text-primary underline-offset-4 hover:underline" href={`/utilities/signatures/history/${job.id}`}>Abrir</a></td></tr>)}</tbody></table></div></section>}
  </div>;
}
