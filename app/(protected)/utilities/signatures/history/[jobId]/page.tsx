import { getGenerationDetail, requireSignatureAdmin } from "@/modules/signatures";
import { HistoryDetailScreen } from "../history-detail-screen";

export const metadata = { title: "Detalle de generación · Generador de firmas" };

export default async function HistoryDetailPage({ params }: { params: Promise<{ jobId: string }> }) {
  const scope = await requireSignatureAdmin();
  const { jobId } = await params;
  return <HistoryDetailScreen detail={await getGenerationDetail(scope, jobId)} />;
}
