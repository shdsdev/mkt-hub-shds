import { ExternalTrackingView } from "./tracking-view";

export default async function ExternalSignatureTrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <main className="min-h-screen bg-background px-4 py-10 text-foreground sm:px-6">
    <div className="mx-auto max-w-3xl">
      <header className="mb-8">
        <p className="text-sm text-muted-foreground">Generador de firmas</p>
        <h1 className="mt-2 font-heading text-3xl font-semibold">Seguimiento de solicitud</h1>
        <p className="mt-2 text-sm text-muted-foreground">Consulta el estado de tu solicitud desde este enlace seguro.</p>
      </header>
      <ExternalTrackingView token={token} />
    </div>
  </main>;
}
