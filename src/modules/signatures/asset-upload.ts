import { SignatureError } from "./errors";
import { validateAssetUpload } from "./schema";
import { renderLimits } from "./scene";
import type { AssetUpload } from "./asset-types";

export type UploadedSignatureAsset = {
  id: string;
  kind: "background" | "font";
  filename: string;
  mime: string;
  dimensions?: { width: number; height: number };
};

export function assetKindLabel(kind: "background" | "font"): string {
  return kind === "background" ? "Fondo" : "Fuente";
}

export async function parseAssetUploadForm(formData: FormData): Promise<AssetUpload> {
  const kind = formData.get("kind");
  const file = formData.get("file");
  if ((kind !== null && kind !== "background" && kind !== "font") || !(file instanceof File)
    || file.size < 1 || file.size > renderLimits.maxBackgroundBytes) {
    throw new SignatureError(400, "El archivo no tiene un formato, tamaño o contenido permitido.");
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const ttf = bytes.length >= 4 && bytes.readUInt32BE(0) === 0x00010000;
  const otf = bytes.toString("ascii", 0, 4) === "OTTO";
  const mime = png ? "image/png" : jpeg ? "image/jpeg" : ttf ? "font/ttf" : otf ? "font/otf" : "";
  if (!mime) throw new SignatureError(400, "El archivo no tiene un formato, tamaño o contenido permitido.");
  const upload: AssetUpload = { kind: png || jpeg ? "background" : "font", bytes, mime, filename: file.name };
  await validateAssetUpload(upload);
  return upload;
}
