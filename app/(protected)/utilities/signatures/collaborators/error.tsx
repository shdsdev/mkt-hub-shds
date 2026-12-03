"use client";
import { Button } from "@/components/ui/button";
export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return <div role="alert" className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6"><h2 className="font-semibold">No se pudieron cargar los colaboradores</h2><p>Revisa tu sesión y vuelve a intentarlo. Si el problema continúa, contacta al administrador.</p><Button type="button" onClick={reset}>Reintentar</Button></div>;
}
