import { Skeleton } from "@/components/ui/skeleton";
export default function Loading() {
  return <div aria-label="Cargando colaboradores" aria-busy="true" className="flex flex-col gap-4"><Skeleton className="h-12 w-64" /><Skeleton className="h-80 w-full" /></div>;
}
