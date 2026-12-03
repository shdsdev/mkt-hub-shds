import { readAsset, requireSignatureAdmin, SignatureError } from "@/modules/signatures";

export const runtime = "nodejs";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ assetId: string }> },
) {
  try {
    const scope = await requireSignatureAdmin();
    const { assetId } = await params;
    const asset = await readAsset(scope, assetId);
    const filename = encodeURIComponent(asset.filename).replace(/['()*]/g, (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
    return new Response(Uint8Array.from(asset.bytes), {
      headers: {
        ...privateHeaders,
        "Content-Type": asset.mime,
        "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${filename}`,
      },
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof SignatureError ? error.message : "No se pudo descargar el archivo privado." },
      { status: error instanceof SignatureError ? error.status : 503, headers: privateHeaders },
    );
  }
}
