import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), create: vi.fn(), update: vi.fn(), catalog: vi.fn(), preview: vi.fn(), commit: vi.fn(), parse: vi.fn() }));
vi.mock("@/modules/signatures", () => ({
  requireSignatureAdmin: mocks.auth, createCollaborator: mocks.create, updateCollaborator: mocks.update,
  createCatalog: mocks.catalog, previewImport: mocks.preview, commitImport: mocks.commit, parseImportFile: mocks.parse,
  IMPORT_MAX_BYTES: 524288, SignatureError: class extends Error {},
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import { saveCollaboratorAction, inspectImportAction, commitImportAction } from "./actions";
describe("signature actions", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.auth.mockResolvedValue({ userId: "u", organizationId: "o" }); });
  it("blocks unauthenticated writes and imports before touching data", async () => {
    mocks.auth.mockRejectedValue(new Error("denied"));
    expect((await saveCollaboratorAction(undefined, {} as never)).ok).toBe(false);
    expect((await inspectImportAction(new FormData())).ok).toBe(false);
    expect(mocks.create).not.toHaveBeenCalled(); expect(mocks.parse).not.toHaveBeenCalled();
  });
  it("scopes valid writes with server session identity", async () => {
    mocks.create.mockResolvedValue({ id: "result" });
    const input = { fullName: "José", email: "jose@example.com", companies: [{ companyId: "d915138a-99d8-4bb9-bb38-e2a41c1ac98a", active: true }] };
    expect(await saveCollaboratorAction(undefined, input)).toMatchObject({ ok: true, data: { id: "result" } });
    expect(mocks.create).toHaveBeenCalledWith({ userId: "u", organizationId: "o" }, input);
  });
  it("rejects invalid preview IDs and oversize uploads without parsing", async () => {
    expect((await commitImportAction("invalid", [])).ok).toBe(false);
    expect(mocks.commit).not.toHaveBeenCalled();
    const form = new FormData(); form.set("file", new File([new Uint8Array(524289)], "test.csv"));
    expect((await inspectImportAction(form)).ok).toBe(false); expect(mocks.parse).not.toHaveBeenCalled();
  });
  it("never exposes internal database errors", async () => {
    mocks.auth.mockRejectedValue(new Error("postgres password private-data"));
    expect(JSON.stringify(await commitImportAction("d915138a-99d8-4bb9-bb38-e2a41c1ac98a", []))).not.toContain("password");
  });
});
