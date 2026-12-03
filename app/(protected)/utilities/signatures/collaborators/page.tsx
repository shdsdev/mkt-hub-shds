import { bootstrapSignatureOrganization, getCollaboratorData, getCollaboratorGenerationHistory, requireSignatureAdmin } from "@/modules/signatures";
import { CollaboratorsScreen } from "./collaborators-screen";
export const metadata = { title: "Colaboradores · Generador de firmas" };
export default async function CollaboratorsPage() {
  const scope = await requireSignatureAdmin();
  await bootstrapSignatureOrganization(scope);
  const [data, generationHistory] = await Promise.all([getCollaboratorData(scope), getCollaboratorGenerationHistory(scope)]);
  return <CollaboratorsScreen initialData={{ ...data, generationHistory }} />;
}
