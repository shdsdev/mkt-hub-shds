import { getTemplateEditorData, requireSignatureAdmin } from "@/modules/signatures";
import { TemplatesScreen } from "./templates-screen";

export const metadata = { title: "Plantillas · Generador de firmas" };

export default async function TemplatesPage() {
  const scope = await requireSignatureAdmin();
  return <TemplatesScreen initialData={await getTemplateEditorData(scope)} />;
}
