import { beforeEach, describe, expect, it, vi } from "vitest";
import CollaboratorsPage from "./page";

const calls = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  bootstrap: vi.fn(),
  getData: vi.fn(),
  getHistory: vi.fn(),
}));
vi.mock("@/modules/signatures", () => ({
  requireSignatureAdmin: calls.requireAdmin,
  bootstrapSignatureOrganization: calls.bootstrap,
  getCollaboratorData: calls.getData,
  getCollaboratorGenerationHistory: calls.getHistory,
}));
vi.mock("./collaborators-screen", () => ({ CollaboratorsScreen: () => null }));

const scope = { userId: "admin", organizationId: "organization" };
beforeEach(() => {
  vi.resetAllMocks();
  calls.requireAdmin.mockResolvedValue(scope);
  calls.getHistory.mockResolvedValue([]);
});

describe("signature collaborator page initialization", () => {
  it("provisions the approved company defaults before loading the first directory", async () => {
    let provisioned = false;
    calls.bootstrap.mockImplementation(async () => { provisioned = true; });
    calls.getData.mockImplementation(async () => ({
      collaborators: [], catalogs: [],
      companies: provisioned ? ["SHADES", "BMIGHTY", "DRAPERY"] : [],
    }));
    const page = await CollaboratorsPage();
    expect(page.props.initialData.companies).toEqual(["SHADES", "BMIGHTY", "DRAPERY"]);
    expect(page.props.initialData.generationHistory).toEqual([]);
  });

  it("does not provision defaults or query private data when authorization fails", async () => {
    calls.requireAdmin.mockRejectedValue(new Error("Unauthorized"));
    await expect(CollaboratorsPage()).rejects.toThrow("Unauthorized");
    expect(calls.bootstrap).not.toHaveBeenCalled();
    expect(calls.getData).not.toHaveBeenCalled();
  });
});
