import { formatDownloadIssues, renderGenerationItem, requireSignatureAdmin } from "@/modules/signatures";

export async function GET(request: Request, { params }: { params: Promise<{ jobId: string; itemId: string }> }) {
  void request;
  const scope = await requireSignatureAdmin();
  const { jobId, itemId } = await params;
  const { result, filename } = await renderGenerationItem(scope, jobId, itemId);
  if (!result.ok) {
    return new Response(`${formatDownloadIssues(result.issues)}\n\nEdita la plantilla en /utilities/signatures/templates y vuelve a generar el archivo.`, {
      status: 422,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }
  return new Response(new Uint8Array(result.png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
