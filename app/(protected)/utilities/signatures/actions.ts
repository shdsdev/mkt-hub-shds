"use server";

import { revalidatePath } from "next/cache";
import {
  requireSignatureAdmin, createCollaborator, updateCollaborator, createCatalog,
  previewImport, commitImport, parseImportFile, IMPORT_MAX_BYTES, SignatureError,
  type CollaboratorInput, type CatalogKind, type ImportMapping, type ImportResolution,
} from "@/modules/signatures";

const path = "/utilities/signatures/collaborators";
type Result<T> = { ok: true; data: T } | { ok: false; error: string };
async function safe<T>(work: () => Promise<T>): Promise<Result<T>> {
  try { return { ok: true, data: await work() }; }
  catch (error) {
    return { ok: false, error: error instanceof SignatureError ? error.message : "No se pudo completar la operación. Actualiza la página e inténtalo nuevamente." };
  }
}
function id(value: unknown): asserts value is string {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new SignatureError(400, "Identificador no válido.");
}
async function fileInput(form: FormData) {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > IMPORT_MAX_BYTES) throw new SignatureError(400, "Selecciona un archivo CSV o XLSX de hasta 512 KB.");
  const sheet = form.get("sheet");
  return { filename: file.name, bytes: Buffer.from(await file.arrayBuffer()), ...(typeof sheet === "string" && sheet ? { sheet } : {}) };
}
export async function saveCollaboratorAction(collaboratorId: string | undefined, input: CollaboratorInput) {
  return safe(async () => {
    const scope = await requireSignatureAdmin();
    if (!input || typeof input.email !== "string" || (!input.fullName && (!input.givenName || !input.paternalSurname)) || !Array.isArray(input.companies) || input.companies.length > 100) throw new SignatureError(400, "Formulario no válido.");
    if (collaboratorId) id(collaboratorId);
    for (const company of input.companies) id(company.companyId);
    for (const value of [input.positionId, input.departmentId]) if (value) id(value);
    if (input.employeeNumber !== undefined && typeof input.employeeNumber !== "string" || input.phone != null && typeof input.phone !== "string" || input.givenName != null && typeof input.givenName !== "string" || input.paternalSurname != null && typeof input.paternalSurname !== "string" || input.maternalSurname != null && typeof input.maternalSurname !== "string") throw new SignatureError(400, "Formulario no válido.");
    const data = collaboratorId ? await updateCollaborator(scope, collaboratorId, input) : await createCollaborator(scope, input);
    revalidatePath(path); return data;
  });
}
export async function createCatalogAction(kind: CatalogKind, name: string) {
  return safe(async () => {
    const scope = await requireSignatureAdmin();
    if (!["position", "department"].includes(kind) || typeof name !== "string") throw new SignatureError(400, "Catálogo no válido.");
    const data = await createCatalog(scope, kind, name);
    revalidatePath(path); return data;
  });
}
export async function inspectImportAction(form: FormData) {
  return safe(async () => {
    await requireSignatureAdmin();
    const parsed = await parseImportFile(await fileInput(form));
    // Do not send every cell to the browser before review.
    return { ...parsed, rows: [], companyValues: [...new Set(parsed.rows.map(r => parsed.defaultMapping.company === undefined ? "" : r[parsed.defaultMapping.company]).filter(Boolean))] };
  });
}
export async function previewImportAction(form: FormData, mapping: ImportMapping, commonCompanyId?: string, companyMapping?: Record<string, string>) {
  return safe(async () => {
    const scope = await requireSignatureAdmin();
    if (commonCompanyId) id(commonCompanyId);
    if (!mapping || typeof mapping !== "object" || Object.keys(mapping).length > 7 || Object.keys(mapping).some(k => !["employeeNumber", "fullName", "email", "phone", "position", "department", "company"].includes(k))) throw new SignatureError(400, "Asignación no válida.");
    if (companyMapping && (typeof companyMapping !== "object" || Object.keys(companyMapping).length > 2000)) throw new SignatureError(400, "Asignación de empresas no válida.");
    for (const value of Object.values(companyMapping ?? {})) if (value) id(value);
    return previewImport(scope, { ...await fileInput(form), mapping, commonCompanyId, companyMapping });
  });
}
export async function commitImportAction(previewId: string, resolutions: ImportResolution[]) {
  return safe(async () => {
    const scope = await requireSignatureAdmin(); id(previewId);
    if (!Array.isArray(resolutions) || resolutions.length > 2000) throw new SignatureError(400, "Resoluciones no válidas.");
    for (const r of resolutions) {
      if (!r || !Number.isInteger(r.row) || !["skip", "update"].includes(r.action)) throw new SignatureError(400, "Resolución no válida.");
      if (r.collaboratorId) id(r.collaboratorId);
    }
    const data = await commitImport(scope, previewId, resolutions);
    revalidatePath(path); return data;
  });
}
