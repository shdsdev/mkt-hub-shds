import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteCompanySettingsAction, updateCompanyColorSettingsAction } from "./actions";

const calls = vi.hoisted(() => ({ authorize: vi.fn(), update: vi.fn(), remove: vi.fn(), revalidate: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: calls.revalidate }));
vi.mock("@/modules/signatures", () => ({
  createCatalog: vi.fn(), createCompany: vi.fn(), getCollaboratorData: vi.fn(), getSignatureSettings: vi.fn(),
  requireSignatureAdmin: calls.authorize, updateCompanyColor: calls.update, updateSignatureSettings: vi.fn(),
  deleteCompany: calls.remove, deleteCatalog: calls.remove,
  SignatureError: class extends Error {},
}));
const id = "33333333-3333-4333-8333-333333333333";
const scope = { userId: "user", organizationId: "org" };
function form() {
  const result = new FormData(); result.set("companyId", id); result.set("color", "#123456"); return result;
}
beforeEach(() => { vi.resetAllMocks(); });
describe("company color settings action", () => {
  it("uses the authenticated scope and refreshes settings and collaborator badges", async () => {
    calls.authorize.mockResolvedValue(scope);
    calls.update.mockResolvedValue({ id, name: "Company", code: "CO", active: true, color: "#123456" });
    expect(await updateCompanyColorSettingsAction({}, form())).toMatchObject({ ok: true, company: { color: "#123456" } });
    expect(calls.update).toHaveBeenCalledExactlyOnceWith(scope, id, "#123456");
    expect(calls.revalidate).toHaveBeenCalledWith("/utilities/signatures/collaborators");
    expect(calls.revalidate).toHaveBeenCalledWith("/utilities/signatures/settings");
  });
  it("does not update colors when authorization fails", async () => {
    calls.authorize.mockRejectedValue(new Error("Sin permiso"));
    expect(await updateCompanyColorSettingsAction({}, form())).toEqual({ error: "Sin permiso" });
    expect(calls.update).not.toHaveBeenCalled();
    expect(calls.revalidate).not.toHaveBeenCalled();
  });

  it("deletes a company with the authenticated scope and refreshes dependent screens", async () => {
    calls.authorize.mockResolvedValue(scope);
    calls.remove.mockResolvedValue(undefined);
    expect(await deleteCompanySettingsAction(id)).toEqual({ ok: true });
    expect(calls.remove).toHaveBeenCalledExactlyOnceWith(scope, id);
    expect(calls.revalidate).toHaveBeenCalledWith("/utilities/signatures/settings");
    expect(calls.revalidate).toHaveBeenCalledWith("/utilities/signatures/collaborators");
  });
});
