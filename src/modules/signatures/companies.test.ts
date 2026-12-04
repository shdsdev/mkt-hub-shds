import { describe, expect, it } from "vitest";
import { createCompanyService } from "./companies";
import type { CollaboratorRepository, CollaboratorState } from "./collaborator-types";

const scope = { userId: "user", organizationId: "org" };
function repository(initial: Partial<CollaboratorState> = {}): CollaboratorRepository {
  const state: CollaboratorState = {
    counter: 0,
    collaborators: [],
    companies: [],
    catalogs: [],
    previews: [],
    ...initial,
  };
  return { transaction: async (_organizationId, work) => work(state) };
}

describe("signature company service", () => {
  it("creates an organization-scoped company", async () => {
    const service = createCompanyService(repository(), async () => scope);
    const company = await service.createCompany(scope, { code: "BM", name: "Bighty" });
    expect(company).toMatchObject({ code: "BM", name: "Bighty", active: true });
  });

  it("rejects duplicate company codes case-insensitively", async () => {
    const service = createCompanyService(repository({
      companies: [{ id: "company", code: "BM", name: "Bighty", active: true }],
    }), async () => scope);
    await expect(service.createCompany(scope, { code: " bm ", name: "Otra empresa" }))
      .rejects.toThrow("El código de empresa ya existe.");
  });

  it("persists a normalized color when creating a company and leaves it optional", async () => {
    const service = createCompanyService(repository(), async () => scope);
    expect(await service.createCompany(scope, { code: "COLOR", name: "Color", color: "#aAbB12" })).toMatchObject({ color: "#AABB12" });
    expect(await service.createCompany(scope, { code: "NEUTRAL", name: "Neutral" })).toMatchObject({ color: null });
    await expect(service.createCompany(scope, { code: "BAD", name: "Bad", color: "red" })).rejects.toThrow("color");
  });

  it("updates and clears the color without changing company identity or activity", async () => {
    const service = createCompanyService(repository({
      companies: [{ id: "company", code: "BM", name: "BMighty", active: false }],
    }), async () => scope);
    expect(await service.updateCompanyColor(scope, "company", "#123456")).toEqual({
      id: "company", code: "BM", name: "BMighty", active: false, color: "#123456",
    });
    expect(await service.updateCompanyColor(scope, "company", "")).toMatchObject({ color: null });
    await expect(service.updateCompanyColor(scope, "company", "#123")).rejects.toThrow("color");
    await expect(service.updateCompanyColor(scope, "other-org-company", "#123456")).rejects.toThrow("encontrada");
    await expect(service.updateCompanyColor({ ...scope, organizationId: "other" }, "company", "#123456")).rejects.toThrow("permiso");
  });

  it("deletes a company only when no collaborator or signature record uses it", async () => {
    const references = {
      async companyUsage() { return { templates: 0, jobs: 0, requests: 0, profiles: 0 }; },
      async catalogUsage() { return { profiles: 0, requests: 0 }; },
    };
    const service = createCompanyService(repository({
      companies: [{ id: "free", code: "FREE", name: "Free", active: true }],
    }), async () => scope, references);
    await service.deleteCompany(scope, "free");
    await expect(service.deleteCompany(scope, "free")).rejects.toThrow("no encontrada");
  });

  it("blocks company deletion with a Spanish explanation of every dependency", async () => {
    const references = {
      async companyUsage() { return { templates: 1, jobs: 2, requests: 1, profiles: 1 }; },
      async catalogUsage() { return { profiles: 0, requests: 0 }; },
    };
    const service = createCompanyService(repository({
      companies: [{ id: "used", code: "USED", name: "Used", active: true }],
      collaborators: [{
        id: "person", employeeNumber: "1", fullName: "Ana", email: "ana@example.com",
        phone: null, positionId: null, departmentId: null, revision: 1,
        companies: [{ companyId: "used", active: true }],
      }],
    }), async () => scope, references);
    await expect(service.deleteCompany(scope, "used")).rejects.toThrow(
      "No se puede eliminar: la empresa está en uso por 1 colaborador, 1 perfil de empresa, 1 plantilla, 2 generaciones, 1 solicitud.",
    );
  });

  it("rejects company deletion across organizations", async () => {
    const service = createCompanyService(repository({
      companies: [{ id: "company", code: "CO", name: "Company", active: true }],
    }), async () => scope);
    await expect(service.deleteCompany({ ...scope, organizationId: "other" }, "company")).rejects.toThrow("permiso");
  });
});
