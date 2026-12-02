import { describe, expect, it } from "vitest";
import { mergeCompanyProfile } from "./company-profiles";

describe("company-specific collaborator profiles", () => {
  it("keeps different contact data for the same person in different companies", () => {
    const result = mergeCompanyProfile({
      existing: {
        companyId: "company-a",
        email: "old-a@example.com",
        phone: "111",
        positionId: "position-a",
        departmentId: null,
        extension: null,
      },
      incoming: {
        companyId: "company-b",
        email: "person-b@example.com",
        phone: "222",
        positionId: "position-b",
        departmentId: "department-b",
        extension: "42",
      },
    });

    expect(result).toEqual({
      companyId: "company-b",
      email: "person-b@example.com",
      phone: "222",
      positionId: "position-b",
      departmentId: "department-b",
      extension: "42",
    });
  });

  it("preserves an existing value when an approved update omits an optional field", () => {
    const result = mergeCompanyProfile({
      existing: {
        companyId: "company-a",
        email: "person@example.com",
        phone: "111",
        positionId: "position-a",
        departmentId: "department-a",
        extension: "42",
      },
      incoming: {
        companyId: "company-a",
        email: "new@example.com",
      },
    });

    expect(result).toMatchObject({
      companyId: "company-a",
      email: "new@example.com",
      phone: "111",
      positionId: "position-a",
      departmentId: "department-a",
      extension: "42",
    });
  });
});
