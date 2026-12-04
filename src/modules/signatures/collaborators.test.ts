import { describe, expect, it } from "vitest";
import { createCollaboratorService } from "./collaborators";
import type { CollaboratorInput } from "./collaborator-types";
import { harness, scope } from "./collaborator-test-support";
const input = (extra: Partial<CollaboratorInput> = {}): CollaboratorInput => ({ fullName: "José Muñoz", email: "jose@example.com", companies: [{ companyId: "co", active: true }], ...extra });
describe("collaborator writes", () => {
  it("allocates sequential engineering numbers and skips manually occupied values", async () => {
    const { service } = harness();
    await service.createCollaborator(scope, input({ employeeNumber: "EMP-000001" }));
    expect((await service.createCollaborator(scope, input())).employeeNumber).toBe("EMP-000002");
  });
  it("preserves leading zeros, immutable identity and increments revision", async () => {
    const { service } = harness(); const first = await service.createCollaborator(scope, input({ employeeNumber: "00012" }));
    const updated = await service.updateCollaborator(scope, first.id, input({ employeeNumber: "00013", expectedRevision: 1 }));
    expect(updated).toMatchObject({ id: first.id, employeeNumber: "00013", revision: 2 });
    await expect(service.updateCollaborator(scope, first.id, input({ expectedRevision: 1 }))).rejects.toThrow(/cambiado/);
  });
  it("serializes duplicate numbers across concurrent writes", async () => {
    const { service } = harness();
    const results = await Promise.allSettled([service.createCollaborator(scope, input({ employeeNumber: "00012" })), service.createCollaborator(scope, input({ employeeNumber: "00012" }))]);
    expect(results.filter(x => x.status === "fulfilled")).toHaveLength(1);
  });
  it("retains associations and history when deactivating", async () => {
    const { service } = harness(); const first = await service.createCollaborator(scope, input());
    await service.setCompanyActivity(scope, first.id, "co", false);
    expect((await service.getData(scope)).collaborators[0]).toMatchObject({ id: first.id, revision: 2, companies: [{ companyId: "co", active: false }] });
  });
  it("requires valid name email company and kind-aware catalogs", async () => {
    const { service } = harness();
    for (const bad of [input({ fullName: "" }), input({ email: "bad" }), input({ companies: [] }), input({ companies: [{ companyId: "foreign", active: true }] }), input({ positionId: "foreign" })]) {
      await expect(service.createCollaborator(scope, bad)).rejects.toThrow();
    }
    const department = await service.createCatalog(scope, "department", "Ventas");
    await expect(service.createCollaborator(scope, input({ positionId: department.id }))).rejects.toThrow();
    expect(await service.createCatalog(scope, "department", " ventas ")).toEqual(department);
  });
  it("stores split names and generates the normalized full name", async () => {
    const { service } = harness();
    const person = await service.createCollaborator(scope, input({
      fullName: undefined,
      givenName: " javier ",
      paternalSurname: " enriquez ",
      maternalSurname: " reyes ",
    }));
    expect(person).toMatchObject({
      givenName: "Javier",
      paternalSurname: "Enriquez",
      maternalSurname: "Reyes",
      fullName: "Javier Enriquez Reyes",
    });
  });
  it("keeps accepting legacy fullName input", async () => {
    const { service } = harness();
    const person = await service.createCollaborator(scope, input({ fullName: "  javier   enriquez " }));
    expect(person.fullName).toBe("Javier Enriquez");
  });
  it("deletes an unused catalog value and blocks one used by a collaborator", async () => {
    const { service } = harness();
    const position = await service.createCatalog(scope, "position", "Directora");
    const person = await service.createCollaborator(scope, input({ positionId: position.id }));
    await expect(service.deleteCatalog(scope, "position", position.id)).rejects.toThrow("1 colaborador");
    await service.updateCollaborator(scope, person.id, input({ positionId: null, expectedRevision: 1 }));
    await service.deleteCatalog(scope, "position", position.id);
    await expect(service.deleteCatalog(scope, "position", position.id)).rejects.toThrow("no está disponible");
  });

  it("blocks catalog deletion when company profiles or requests still use it", async () => {
    const { repository } = harness();
    const service = createCollaboratorService(repository, async () => scope, {
      async companyUsage() { return { templates: 0, jobs: 0, requests: 0, profiles: 0 }; },
      async catalogUsage() { return { profiles: 1, requests: 2 }; },
    });
    const department = await service.createCatalog(scope, "department", "Ventas");
    await expect(service.deleteCatalog(scope, "department", department.id)).rejects.toThrow(
      "No se puede eliminar: el valor está en uso por 1 perfil de empresa, 2 solicitudes.",
    );
  });

  it("reauthorizes every read/write and rejects forged org or actor", async () => {
    const { service, repository } = harness();
    await expect(service.getData({ ...scope, organizationId: "foreign" })).rejects.toThrow(/permiso/);
    const denied = createCollaboratorService(repository, async () => { throw new Error("inactive"); });
    await expect(denied.createCollaborator(scope, input())).rejects.toThrow("inactive");
  });
});
