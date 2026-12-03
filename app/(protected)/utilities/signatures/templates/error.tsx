"use client";

export default function Error({ reset }: { reset: () => void }) {
  return <section className="rounded-2xl border border-destructive/40 bg-card p-6"><h1 className="text-xl font-semibold">No se pudieron cargar las plantillas</h1><p className="mt-2 text-sm text-muted-foreground">Actualiza la página e inténtalo nuevamente.</p><button type="button" onClick={reset} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">Reintentar</button></section>;
}
