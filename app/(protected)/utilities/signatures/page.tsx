import { redirect } from "next/navigation";
import { requireSignatureAdmin } from "@/modules/signatures";
export default async function SignaturesPage() {
  await requireSignatureAdmin();
  redirect("/utilities/signatures/collaborators");
}
