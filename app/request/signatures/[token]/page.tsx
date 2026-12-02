import { notFound } from "next/navigation";
import { getExternalRequestFormData } from "@/modules/signatures";
import { ExternalSignatureRequestForm } from "./request-form";

export default async function ExternalSignatureRequestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await getExternalRequestFormData(token);
  if (!data) notFound();
  return <main className="min-h-screen bg-background px-4 py-10 text-foreground sm:px-6">
    <div className="mx-auto max-w-4xl">
      <header className="mb-8">
        <p className="text-sm text-muted-foreground">Generador de firmas</p>
        <h1 className="mt-2 font-heading text-3xl font-semibold">Solicitar firmas y perfiles</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Captura uno o varios colaboradores. El equipo interno revisará la información antes de generar cualquier archivo.</p>
      </header>
      <ExternalSignatureRequestForm token={token} data={data} />
    </div>
  </main>;
}
