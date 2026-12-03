import { getGenerationHistory, requireSignatureAdmin } from "@/modules/signatures";
import { HistoryScreen } from "./history-screen";

export const metadata = { title: "Historial · Generador de firmas" };

export default async function HistoryPage() {
  const scope = await requireSignatureAdmin();
  return <HistoryScreen initialData={await getGenerationHistory(scope)} />;
}
