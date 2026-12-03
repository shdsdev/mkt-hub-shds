import { createHash, randomUUID } from "node:crypto";
import type { AdminScope } from "./asset-types";
import type { CollaboratorState, ImportFile, ImportPreview, ImportResolution, ImportRow, ImportSummary } from "./collaborator-types";
import { createCollaboratorService, ensureCatalog, fail, normalize, writeCollaborator } from "./collaborators";
import { parseImportFile } from "./import-parser";

// JSONB preserves values, not object-key order. Hash canonical keys at every depth
// so a persisted/reloaded preview has the same integrity hash as its original.
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value, (_key, nested: unknown) =>
  nested && typeof nested === "object" && !Array.isArray(nested)
    ? Object.fromEntries(Object.entries(nested).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0))
    : nested,
)).digest("hex");
// A deliberately conservative snapshot: even an unrelated org edit asks for a fresh review.
export const collaboratorStateHash = (s: CollaboratorState) => {
  const sorted = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
  return hash({
    collaborators: sorted(s.collaborators).map(c => ({ ...c, companies: [...c.companies].sort((a, b) => a.companyId.localeCompare(b.companyId)) })),
    companies: sorted(s.companies), catalogs: sorted(s.catalogs),
  });
};
const previewHash = (p: Pick<ImportPreview, "rows">) => hash(p.rows);

export function createImportService(service: ReturnType<typeof createCollaboratorService>) {
  return {
    async previewImport(scope: AdminScope, file: ImportFile): Promise<ImportPreview> {
      // Authenticate before inspecting even in-memory private file bytes.
      await service.run(scope, () => undefined);
      const parsed = await parseImportFile(file);
      if (!parsed.selectedSheet) fail("Selecciona explícitamente una hoja del libro.");
      const mapping = file.mapping ?? parsed.defaultMapping;
      const indices = Object.values(mapping);
      if (indices.some(i => !Number.isInteger(i) || i! < 0 || i! >= parsed.headers.length) || new Set(indices).size !== indices.length) fail("La asignación de columnas no es válida.");
      if (mapping.fullName === undefined || mapping.email === undefined) fail("Asigna las columnas de nombre y correo.");
      return service.run(scope, state => {
        const seenNumbers = new Set<string>(), seenEmails = new Set<string>(), seenTargets = new Set<string>();
        const rows: ImportRow[] = parsed.rows.map((cells, index) => {
          const values = Object.fromEntries(Object.entries(mapping).map(([key, column]) => [key, cells[column!] ?? ""])) as ImportRow["values"];
          const row: ImportRow = { row: parsed.rowNumbers[index], values, companyIds: [], candidates: [], errors: [], changes: [], newCatalogs: [] };
          const number = values.employeeNumber, email = normalize(values.email ?? "");
          if (values.phone && values.phone.length > 80) row.errors.push("El teléfono supera 80 caracteres.");
          if ([values.position, values.department].some(v => v && v.length > 160)) row.errors.push("El puesto o área supera 160 caracteres.");
          if (!values.fullName || values.fullName.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) row.errors.push("Nombre o correo no válido.");
          if (number && (number.length > 64 || seenNumbers.has(number))) row.errors.push("Número de empleado repetido o no válido.");
          if (seenEmails.has(email)) row.errors.push("Correo repetido en el archivo.");
          if (number) seenNumbers.add(number);
          seenEmails.add(email);
          const byNumber = number ? state.collaborators.find(c => c.employeeNumber === number) : undefined;
          const byEmail = state.collaborators.filter(c => normalize(c.email) === email);
          row.candidates = [...new Set([...(byNumber ? [byNumber.id] : []), ...byEmail.map(c => c.id)])];
          if (number) {
            if ((!byNumber && byEmail.length) || byEmail.some(c => c.id !== byNumber?.id)) row.conflict = "El número y el correo no identifican de forma inequívoca a la misma persona.";
            else row.targetId = byNumber?.id;
          } else if (byEmail.length > 1) row.conflict = "Hay varios colaboradores con ese correo.";
          else row.targetId = byEmail[0]?.id;
          if (row.targetId && seenTargets.has(row.targetId)) row.errors.push("Varias filas modifican a la misma persona.");
          if (row.targetId) seenTargets.add(row.targetId);
          if (file.commonCompanyId) row.companyIds.push(file.commonCompanyId);
          if (values.company) {
            for (const token of values.company.split(/[|;]/).map(s => s.trim()).filter(Boolean)) {
              const explicit = file.companyMapping?.[token];
              const matches = state.companies.filter(c => normalize(c.code) === normalize(token) || normalize(c.name) === normalize(token));
              const companyId = explicit || (matches.length === 1 ? matches[0].id : undefined);
              if (companyId) row.companyIds.push(companyId);
              else row.errors.push(`Empresa sin asignar: ${token}.`);
            }
          }
          row.companyIds = [...new Set(row.companyIds)];
          if (!row.companyIds.length || row.companyIds.some(id => !state.companies.some(c => c.id === id && c.active))) row.errors.push("Selecciona una empresa existente y activa.");
          const existing = state.collaborators.find(c => c.id === row.targetId);
          for (const [field, value] of Object.entries(values)) {
            if (field === "company" || (field === "employeeNumber" && !value)) continue;
            if (field === "position" || field === "department") {
              const entry = state.catalogs.find(c => c.kind === field && normalize(c.name) === normalize(value!));
              if (value && !entry) row.newCatalogs.push({ kind: field, name: value! });
              if (entry && !entry.active) row.errors.push("El catálogo está inactivo.");
              const current = state.catalogs.find(c => c.id === existing?.[`${field}Id`])?.name ?? "";
              if (value !== current) row.changes.push(`${field === "position" ? "Puesto" : "Área"}: ${current || "—"} → ${value || "(vacío)"}`);
            } else if (value !== (existing?.[field as keyof typeof existing] ?? "")) {
              const labels: Record<string, string> = { employeeNumber: "Número", fullName: "Nombre", email: "Correo", phone: "Teléfono" };
              const current = existing?.[field as keyof typeof existing];
              row.changes.push(`${labels[field] ?? field}: ${typeof current === "string" && current ? current : "—"} → ${value || "(vacío)"}`);
            }
          }
          for (const companyId of row.companyIds) if (!existing?.companies.some(c => c.companyId === companyId && c.active)) row.changes.push(`Empresa: ${state.companies.find(c => c.id === companyId)?.name}`);
          return row;
        });
        if (!rows.length) fail("El archivo no contiene colaboradores.");
        const preview: ImportPreview = {
          id: randomUUID(), hash: previewHash({ rows }), expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(), rows,
          counts: {
            additions: rows.filter(r => !r.targetId && !r.conflict && !r.errors.length).length,
            changes: rows.filter(r => r.targetId && !r.conflict && !r.errors.length).length,
            conflicts: rows.filter(r => r.conflict).length, errors: rows.filter(r => r.errors.length).length,
            newCatalogs: new Set(rows.flatMap(r => r.newCatalogs.map(c => `${c.kind}:${normalize(c.name)}`))).size,
          },
        };
        // Retain applied receipts for retry; prune only uncommitted expired private previews.
        state.previews = state.previews.filter(p => p.summary || Date.parse(p.expiresAt) > Date.now());
        if (state.previews.filter(p => !p.summary).length >= 20) fail("Hay demasiadas revisiones abiertas. Espera a que expiren.");
        state.previews.push({ ...preview, actorId: scope.userId, organizationId: scope.organizationId, baseHash: collaboratorStateHash(state) });
        return preview;
      });
    },
    async commitImport(scope: AdminScope, previewId: string, resolutions: ImportResolution[]): Promise<ImportSummary> {
      return service.run(scope, state => {
        const p = state.previews.find(p => p.id === previewId && p.actorId === scope.userId && p.organizationId === scope.organizationId);
        if (!p) fail("Revisión no encontrada.");
        if (p.summary) return p.summary;
        if (Date.parse(p.expiresAt) <= Date.now()) fail("La revisión ha expirado. Crea una nueva.");
        if (previewHash(p) !== p.hash) fail("La integridad de la revisión no es válida.");
        if (collaboratorStateHash(state) !== p.baseHash) fail("Los datos han cambiado. Crea una nueva revisión.");
        if (!Array.isArray(resolutions) || resolutions.length > p.rows.length || new Set(resolutions.map(r => r.row)).size !== resolutions.length || resolutions.some(r => !p.rows.some(row => row.row === r.row) || !["skip", "update"].includes(r.action))) fail("Las resoluciones no son válidas.");
        const summary = { added: 0, updated: 0, skipped: 0 }, touched = new Set<string>();
        for (const row of p.rows) {
          const resolution = resolutions.find(r => r.row === row.row);
          if (resolution?.action === "skip") { summary.skipped++; continue; }
          if (row.errors.length) fail(`La fila ${row.row} contiene errores. Corrige el archivo o excluye la fila.`);
          if (row.conflict && (resolution?.action !== "update" || !resolution.collaboratorId || !row.candidates.includes(resolution.collaboratorId))) fail(`Resuelve el conflicto de identidad de la fila ${row.row}.`);
          if (!row.conflict && resolution?.action === "update") fail("No se puede cambiar el destino de una fila sin conflicto.");
          const targetId = row.conflict ? resolution?.collaboratorId : row.targetId;
          if (targetId && touched.has(targetId)) fail("Varias filas intentan modificar a la misma persona.");
          if (targetId) touched.add(targetId);
          const existing = state.collaborators.find(c => c.id === targetId);
          // Resolving one identity never permits stealing another person's number/email.
          const number = row.values.employeeNumber || existing?.employeeNumber;
          const email = normalize(row.values.email!);
          if (state.collaborators.some(c => c.id !== targetId && (c.employeeNumber === number || normalize(c.email) === email))) fail(`La fila ${row.row} aún entra en conflicto con otra persona. Exclúyela y corrige los datos.`);
          const catalogs: { positionId?: string | null; departmentId?: string | null } = {};
          for (const kind of ["position", "department"] as const) {
            if (row.values[kind] !== undefined) catalogs[`${kind}Id`] = row.values[kind] ? ensureCatalog(state, kind, row.values[kind]!).id : null;
          }
          writeCollaborator(state, {
            employeeNumber: number, fullName: row.values.fullName!, email,
            ...(row.values.phone === undefined ? {} : { phone: row.values.phone }),
            ...catalogs, expectedRevision: existing?.revision,
            companies: row.companyIds.map(companyId => ({ companyId, active: true })),
          }, targetId, true);
          if (existing) summary.updated++; else summary.added++;
        }
        p.summary = summary;
        return summary;
      });
    },
  };
}
async function service() {
  const [{ collaboratorRepository }, { requireSignatureAdmin }] = await Promise.all([import("./collaborator-repository"), import("./access")]);
  return createImportService(createCollaboratorService(collaboratorRepository, requireSignatureAdmin));
}
export const previewImport = async (scope: AdminScope, file: ImportFile) => (await service()).previewImport(scope, file);
export const commitImport = async (scope: AdminScope, id: string, resolutions: ImportResolution[]) => (await service()).commitImport(scope, id, resolutions);
