import { describe, expect, it } from "vitest";
import { validateExternalRequestInput } from "./external-request-validation";

describe("external request validation", () => {
  it("accepts multiple companies with product choices per person", () => {
    expect(validateExternalRequestInput({
      people: [{
        fullName: "Ana Pérez",
        companies: [
          { companyId: "company-a", email: "ana.a@example.com", position: "Marketing", products: ["signature", "profile"] },
          { companyId: "company-b", email: "ana.b@example.com", position: "Dirección", products: ["signature"] },
        ],
      }],
    }, {
      companyIds: new Set(["company-a", "company-b"]),
      availableProducts: ["signature", "profile"],
      maxPeople: 100,
    })).toMatchObject({ people: [{ companies: [{ companyId: "company-a" }, { companyId: "company-b" }] }] });
  });

  it("rejects missing name, email, cargo, or products", () => {
    expect(() => validateExternalRequestInput({
      people: [{ fullName: "", companies: [{ companyId: "company-a", email: "", position: "", products: [] }] }],
    }, {
      companyIds: new Set(["company-a"]),
      availableProducts: ["signature", "profile"],
      maxPeople: 100,
    })).toThrow("El nombre, correo y cargo son obligatorios.");
  });
});
