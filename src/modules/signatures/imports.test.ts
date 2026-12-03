import { describe, expect, it } from "vitest";
import { harness, scope } from "./collaborator-test-support";
import { createImportService } from "./imports";
import { parseImportFile } from "./import-parser";

const file = (csv: string) => ({ filename: "people.csv", bytes: Buffer.from(csv), commonCompanyId: "co" });
describe("reviewed imports", () => {
  it("previews and commits new rows only after confirmation; retries are idempotent", async () => {
    const h = harness(), imports = createImportService(h.service);
    const preview = await imports.previewImport(scope, file("numero,nombre,correo,puesto\n00012,José,jose@example.com,Director"));
    expect(h.state().collaborators).toHaveLength(0);
    expect(preview.rows[0]).toMatchObject({ values: { employeeNumber: "00012" }, newCatalogs: [{ kind: "position", name: "Director" }] });
    expect(await imports.commitImport(scope, preview.id, [])).toEqual({ added: 1, updated: 0, skipped: 0 });
    expect(await imports.commitImport(scope, preview.id, [])).toEqual({ added: 1, updated: 0, skipped: 0 });
    expect(h.state().collaborators).toHaveLength(1);
  });
  it("matches email only without number and preserves optional values and unmentioned links", async () => {
    const h = harness(), imports = createImportService(h.service);
    const old = await h.service.createCollaborator(scope, { fullName: "Old", email: "jose@example.com", phone: "123", employeeNumber: "00012", companies: [{ companyId: "other", active: true }] });
    const p = await imports.previewImport(scope, file("nombre,correo\nJosé,jose@example.com"));
    expect(p.rows[0].targetId).toBe(old.id);
    await imports.commitImport(scope, p.id, []);
    expect(h.state().collaborators[0]).toMatchObject({ employeeNumber: "00012", phone: "123", companies: [{ companyId: "other", active: true }, { companyId: "co", active: true }] });
  });
  it("blocks unknown number/existing email until explicit resolution", async () => {
    const h = harness(), imports = createImportService(h.service);
    const old = await h.service.createCollaborator(scope, { fullName: "Old", email: "jose@example.com", employeeNumber: "00012", companies: [{ companyId: "co", active: true }] });
    const p = await imports.previewImport(scope, file("numero,nombre,correo\n999,José,jose@example.com"));
    expect(p.counts.conflicts).toBe(1);
    await expect(imports.commitImport(scope, p.id, [])).rejects.toThrow(/conflicto/);
    await imports.commitImport(scope, p.id, [{ row: 2, action: "update", collaboratorId: old.id }]);
    expect(h.state().collaborators[0].employeeNumber).toBe("999");
  });
  it("never merges two people when number/email disagree", async () => {
    const h = harness(), imports = createImportService(h.service);
    for (const [employeeNumber, email] of [["1", "one@example.com"], ["2", "two@example.com"]]) await h.service.createCollaborator(scope, { fullName: "Name", employeeNumber, email, companies: [{ companyId: "co", active: true }] });
    const p = await imports.previewImport(scope, file("numero,nombre,correo\n1,Changed,two@example.com"));
    expect(p.rows[0].candidates).toHaveLength(2);
    await expect(imports.commitImport(scope, p.id, [{ row: 2, action: "update", collaboratorId: p.rows[0].candidates[1] }])).rejects.toThrow();
    expect(h.state().collaborators.map(c => c.fullName)).toEqual(["Name", "Name"]);
    await imports.commitImport(scope, p.id, [{ row: 2, action: "skip" }]);
  });
  it("rejects stale, expired, tampered and wrong-actor previews", async () => {
    const h = harness(), imports = createImportService(h.service);
    const p = await imports.previewImport(scope, file("nombre,correo\nJosé,jose@example.com"));
    await h.service.createCatalog(scope, "department", "Sales");
    await expect(imports.commitImport(scope, p.id, [])).rejects.toThrow(/cambiado/);
    const fresh = await imports.previewImport(scope, file("nombre,correo\nJosé,jose@example.com"));
    h.state().previews.find(x => x.id === fresh.id)!.rows[0].values.fullName = "Tampered";
    await expect(imports.commitImport(scope, fresh.id, [])).rejects.toThrow(/integridad/);
    const expired = await imports.previewImport(scope, file("nombre,correo\nJosé,jose@example.com"));
    h.state().previews.find(x => x.id === expired.id)!.expiresAt = "2000-01-01";
    await expect(imports.commitImport(scope, expired.id, [])).rejects.toThrow(/expirado/);
    await expect(imports.commitImport({ ...scope, userId: "other" }, p.id, [])).rejects.toThrow();
  });
  it("shows duplicate identities and unmapped companies as blocking row errors", async () => {
    const h = harness(), imports = createImportService(h.service);
    const p = await imports.previewImport(scope, { ...file("numero,nombre,correo,empresa\n1,A,a@example.com,Typo\n1,B,b@example.com,CO"), commonCompanyId: undefined });
    expect(p.counts.errors).toBe(2);
    await expect(imports.commitImport(scope, p.id, [])).rejects.toThrow();
    expect(h.state().companies).toHaveLength(2);
  });
});
describe("server parser", () => {
  it("preserves quoted CSV and zeros and rejects unsupported formats, formulas and limits", async () => {
    expect((await parseImportFile(file('numero,nombre,correo\n00012,"Muñoz, José",jose@example.com'))).rows[0]).toEqual(["00012", "Muñoz, José", "jose@example.com"]);
    for (const filename of ["people.xls", "people.xlsm", "people.exe"]) await expect(parseImportFile({ ...file("x"), filename })).rejects.toThrow();
    await expect(parseImportFile(file('name,email\n"=HYPERLINK(""url"")",a@example.com'))).rejects.toThrow(/fórmulas/);
    await expect(parseImportFile({ ...file(""), bytes: Buffer.alloc(524289) })).rejects.toThrow(/512/);
    await expect(parseImportFile(file("a\n" + "row\n".repeat(2001)))).rejects.toThrow(/2000/);
  });
  it("retains source row numbers after blank CSV records", async () => {
    const parsed = await parseImportFile(file("name,email\n\nJosé,jose@example.com"));
    expect(parsed.rowNumbers).toEqual([3]);
  });
});
