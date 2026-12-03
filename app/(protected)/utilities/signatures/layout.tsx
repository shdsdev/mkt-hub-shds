import { requireSignatureAdmin } from "@/modules/signatures";
export default async function SignaturesLayout({ children }: { children: React.ReactNode }) {
  await requireSignatureAdmin();
  return <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pb-28 md:p-8">{children}</div>;
}
