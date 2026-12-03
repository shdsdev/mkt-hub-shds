import { getGenerationData, requireSignatureAdmin } from "@/modules/signatures";
import { GenerationScreen } from "./generation-screen";

export const metadata = { title: "Generaciones · Generador de firmas" };

export default async function GenerationPage() {
  const scope = await requireSignatureAdmin();
  return <GenerationScreen initialData={await getGenerationData(scope)} />;
}
