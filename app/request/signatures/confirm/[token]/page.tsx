import { ExternalRequestConfirmationView } from "./confirmation-view";
import { getExternalRequestConfirmationStatus } from "@/modules/signatures";

export default async function ExternalRequestConfirmationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const status = await getExternalRequestConfirmationStatus(token);
  return <main className="min-h-screen bg-background px-4 py-10 text-foreground sm:px-6">
    <div className="mx-auto max-w-xl">
      <header className="mb-8">
        <p className="text-sm text-muted-foreground">Generador de firmas</p>
        <h1 className="mt-2 font-heading text-3xl font-semibold">Confirma tu solicitud</h1>
        <p className="mt-2 max-w-lg text-sm text-muted-foreground">Confirma para enviarla al equipo interno. El enlace solo puede usarse una vez.</p>
      </header>
      <ExternalRequestConfirmationView token={token} status={status} />
    </div>
  </main>;
}
