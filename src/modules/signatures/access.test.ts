import { describe, expect, it } from "vitest";
import { authorizeSignatureUser } from "./access";

const user = {
  id: "11111111-1111-4111-8111-111111111111",
  profile: {
    organizationId: "22222222-2222-4222-8222-222222222222",
    role: "ADMIN",
    status: "active",
  },
};

describe("signature administrator access", () => {
  it("rejects anonymous users", () => {
    expect(() => authorizeSignatureUser(undefined)).toThrowError(expect.objectContaining({ status: 401 }));
  });

  it.each(["VIEWER", "MARKETING_USER", "MARKETING_MANAGER", "RECEPTION", "EVENT_EDITOR"])("rejects %s", (role) => {
    expect(() => authorizeSignatureUser({ ...user, profile: { ...user.profile, role } }))
      .toThrowError(expect.objectContaining({ status: 403 }));
  });

  it("rejects disabled administrators", () => {
    expect(() => authorizeSignatureUser({ ...user, profile: { ...user.profile, status: "disabled" } }))
      .toThrowError(expect.objectContaining({ status: 403 }));
  });

  it("derives the organization from the authenticated profile, not request parameters", () => {
    expect(authorizeSignatureUser(user)).toEqual({ userId: user.id, organizationId: user.profile.organizationId });
  });
});
