import { describe, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => vi.fn());
vi.mock("@/modules/signatures", () => ({ requireSignatureAdmin: auth }));
import Layout from "./layout";
describe("signature direct route authorization", () => {
  it("does not render protected content for a rejected administrator", async () => {
    auth.mockRejectedValueOnce(new Error("inactive administrator"));
    await expect(Layout({ children: "private" })).rejects.toThrow("inactive administrator");
  });
  it("renders only after active admin authorization", async () => {
    auth.mockResolvedValueOnce({ userId: "admin", organizationId: "org" });
    expect((await Layout({ children: "private" })).props.children).toBe("private");
  });
});
