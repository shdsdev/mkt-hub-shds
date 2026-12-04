import { randomUUID } from "node:crypto";
import type { AdminScope } from "./asset-types";
import type { CatalogKind, Collaborator, CollaboratorInput, CollaboratorRepository, CollaboratorState } from "./collaborator-types";
import type { ClientCollaboratorGenerationHistory } from "./client";
import type { SignatureDeletionReferences } from "./deletion-references";
import { SignatureError } from "./errors";
import { composeFullName, normalizePersonName } from "./name-normalization";

export function fail(message: string): never { throw new SignatureError(400, message); }
export const normalize = (value: string) => value.trim().toLowerCase();

function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function writeCollaborator(state: CollaboratorState, input: CollaboratorInput, id?: string, mergeLinks = false): Collaborator {
  const existing = id ? state.collaborators.find(c => c.id === id) : undefined;
  if (id && !existing) fail("Colaborador no encontrado.");
  if (existing && input.expectedRevision !== existing.revision) fail("Los datos han cambiado. Actualiza la página y revisa nuevamente.");
  const hasSplitName = [input.givenName, input.paternalSurname, input.maternalSurname]
    .some(value => value !== undefined && value !== null);
  const givenName = hasSplitName ? normalizePersonName(input.givenName ?? "") : existing?.givenName ?? null;
  const paternalSurname = hasSplitName ? normalizePersonName(input.paternalSurname ?? "") : existing?.paternalSurname ?? null;
  const maternalSurname = hasSplitName ? normalizePersonName(input.maternalSurname ?? "") || null : existing?.maternalSurname ?? null;
  const fullName = hasSplitName
    ? composeFullName(givenName ?? "", paternalSurname ?? "", maternalSurname)
    : normalizePersonName(input.fullName ?? existing?.fullName ?? "");
  const email = input.email?.trim().toLowerCase();
  if (hasSplitName && (!givenName || !paternalSurname)) fail("Indica el nombre y el apellido paterno.");
  if (!fullName || fullName.length > 200 || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Indica un nombre y correo electrónico válidos.");
  if (!Array.isArray(input.companies) || (!existing && !input.companies.length) || input.companies.length > 100) fail("Selecciona al menos una empresa.");
  for (const link of input.companies) {
    const company = state.companies.find(c => c.id === link.companyId);
    if (!company || typeof link.active !== "boolean" || (link.active && !company.active)) fail("La empresa no está disponible.");
  }
  for (const kind of ["position", "department"] as const) {
    const value = input[`${kind}Id`];
    if (value && !state.catalogs.some(c => c.id === value && c.kind === kind && c.active)) fail("El catálogo seleccionado no está disponible.");
  }
  let employeeNumber = input.employeeNumber?.trim() || existing?.employeeNumber;
  if (!employeeNumber) {
    do {
      state.counter += 1;
      if (!Number.isSafeInteger(state.counter) || state.counter > 2147483646) fail("La secuencia de colaboradores está agotada.");
      employeeNumber = `EMP-${String(state.counter).padStart(6, "0")}`;
    } while (state.collaborators.some(c => c.employeeNumber === employeeNumber));
  }
  if (employeeNumber.length > 64 || /[\u0000-\u001f]/.test(employeeNumber)) fail("El número de empleado no es válido.");
  if (state.collaborators.some(c => c.id !== id && c.employeeNumber === employeeNumber)) fail("El número de empleado ya existe.");
  if (input.phone && input.phone.length > 80) fail("El teléfono es demasiado largo.");
  const links = new Map((existing?.companies ?? []).map(c => [c.companyId, { ...c, active: mergeLinks ? c.active : false }]));
  for (const link of input.companies) links.set(link.companyId, link);
  const record: Collaborator = {
    id: existing?.id ?? randomUUID(), employeeNumber, fullName,
    givenName, paternalSurname, maternalSurname, email,
    phone: input.phone === undefined ? existing?.phone ?? null : input.phone?.trim() || null,
    positionId: input.positionId === undefined ? existing?.positionId ?? null : input.positionId,
    departmentId: input.departmentId === undefined ? existing?.departmentId ?? null : input.departmentId,
    revision: (existing?.revision ?? 0) + 1, companies: [...links.values()],
  };
  if (existing) state.collaborators[state.collaborators.indexOf(existing)] = record;
  else state.collaborators.push(record);
  return record;
}

export function ensureCatalog(state: CollaboratorState, kind: CatalogKind, name: string) {
  if (!["position", "department"].includes(kind) || !name?.trim() || name.trim().length > 160) fail("Indica un valor de catálogo válido.");
  const found = state.catalogs.find(c => c.kind === kind && normalize(c.name) === normalize(name));
  if (found) {
    if (!found.active) fail("El valor de catálogo está inactivo.");
    return found;
  }
  const entry = { id: randomUUID(), kind, name: name.trim(), active: true };
  state.catalogs.push(entry); return entry;
}

export function createCollaboratorService(
  repository: CollaboratorRepository,
  authorize: () => Promise<AdminScope>,
  references?: SignatureDeletionReferences,
) {
  async function run<T>(scope: AdminScope, work: (state: CollaboratorState) => T | Promise<T>) {
    const current = await authorize();
    if (current.organizationId !== scope.organizationId || current.userId !== scope.userId) throw new SignatureError(403, "No tienes permiso para esta organización.");
    return repository.transaction(scope.organizationId, work);
  }
  return {
    run,
    getData: (scope: AdminScope) => run(scope, s => ({ collaborators: s.collaborators, companies: s.companies, catalogs: s.catalogs })),
    createCollaborator: (scope: AdminScope, input: CollaboratorInput) => run(scope, s => writeCollaborator(s, input)),
    updateCollaborator: (scope: AdminScope, id: string, input: CollaboratorInput) => run(scope, s => writeCollaborator(s, input, id)),
    createCatalog: (scope: AdminScope, kind: CatalogKind, name: string) => run(scope, s => ensureCatalog(s, kind, name)),
    deleteCatalog: (scope: AdminScope, kind: CatalogKind, id: string) => run(scope, async s => {
      const entry = s.catalogs.find(catalog => catalog.id === id && catalog.kind === kind);
      if (!entry) throw new SignatureError(404, "El valor del catálogo no está disponible.");
      const collaboratorCount = s.collaborators.filter(person =>
        kind === "position" ? person.positionId === id : person.departmentId === id,
      ).length;
      const usage = await references?.catalogUsage(scope.organizationId, kind, id) ?? { profiles: 0, requests: 0 };
      const blockers = [
        collaboratorCount ? plural(collaboratorCount, "colaborador", "colaboradores") : null,
        usage.profiles ? plural(usage.profiles, "perfil de empresa", "perfiles de empresa") : null,
        usage.requests ? plural(usage.requests, "solicitud", "solicitudes") : null,
      ].filter(Boolean);
      if (blockers.length > 0) {
        throw new SignatureError(400, `No se puede eliminar: el valor está en uso por ${blockers.join(", ")}.`);
      }
      s.catalogs = s.catalogs.filter(catalog => catalog.id !== id);
    }),
    setCompanyActivity: (scope: AdminScope, id: string, companyId: string, active: boolean) => run(scope, s => {
      const c = s.collaborators.find(c => c.id === id);
      if (!c || !c.companies.some(l => l.companyId === companyId)) fail("Asociación no encontrada.");
      writeCollaborator(s, { ...c, expectedRevision: c.revision, companies: [{ companyId, active }] }, id, true);
    }),
  };
}

async function service() {
  const [{ collaboratorRepository }, { requireSignatureAdmin }, { defaultDeletionReferences }] = await Promise.all([
    import("./collaborator-repository"),
    import("./access"),
    import("./deletion-references"),
  ]);
  return createCollaboratorService(collaboratorRepository, requireSignatureAdmin, defaultDeletionReferences());
}
export const getCollaboratorData = async (scope: AdminScope) => (await service()).getData(scope);
export const createCollaborator = async (scope: AdminScope, input: CollaboratorInput) => (await service()).createCollaborator(scope, input);
export const updateCollaborator = async (scope: AdminScope, id: string, input: CollaboratorInput) => (await service()).updateCollaborator(scope, id, input);
export const setCompanyActivity = async (scope: AdminScope, id: string, companyId: string, active: boolean) => (await service()).setCompanyActivity(scope, id, companyId, active);
export const createCatalog = async (scope: AdminScope, kind: CatalogKind, name: string) => (await service()).createCatalog(scope, kind, name);
export const deleteCatalog = async (scope: AdminScope, kind: CatalogKind, id: string) => (await service()).deleteCatalog(scope, kind, id);

export type CollaboratorGenerationHistory = ClientCollaboratorGenerationHistory;

export async function getCollaboratorGenerationHistory(scope: AdminScope): Promise<CollaboratorGenerationHistory[]> {
  const { and, desc, eq } = await import("drizzle-orm");
  const { db } = await import("@/db/client");
  const { signatureCompanies, signatureJobItems, signatureJobs } = await import("./db");
  return db.select({
    collaboratorId: signatureJobItems.collaboratorId,
    jobId: signatureJobs.id,
    itemId: signatureJobItems.id,
    companyName: signatureCompanies.name,
    type: signatureJobItems.type,
    generationStatus: signatureJobItems.generationStatus,
    deliveryMode: signatureJobs.deliveryMode,
    createdAt: signatureJobItems.createdAt,
    completedAt: signatureJobItems.completedAt,
    lastError: signatureJobItems.lastError,
  }).from(signatureJobItems)
    .innerJoin(signatureJobs, and(eq(signatureJobs.id, signatureJobItems.jobId), eq(signatureJobs.organizationId, scope.organizationId)))
    .innerJoin(signatureCompanies, and(eq(signatureCompanies.id, signatureJobItems.companyId), eq(signatureCompanies.organizationId, scope.organizationId)))
    .where(eq(signatureJobItems.organizationId, scope.organizationId))
    .orderBy(desc(signatureJobItems.createdAt));
}
