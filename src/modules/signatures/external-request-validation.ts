import type { ExternalRequestProduct } from "./external-request-types";
import { normalizeEmail } from "./external-request-verification";

export type ExternalRequestLineInput = {
  companyId: string;
  email: string;
  position: string;
  phone?: string | null;
  extension?: string | null;
  products: ExternalRequestProduct[];
};

export type ExternalRequestPersonInput = {
  fullName: string;
  companies: ExternalRequestLineInput[];
};

export type ExternalRequestInput = {
  people: ExternalRequestPersonInput[];
};

export function validateExternalRequestInput(
  input: unknown,
  options: { companyIds: Set<string>; availableProducts: ExternalRequestProduct[]; maxPeople: number },
): ExternalRequestInput {
  if (!input || typeof input !== "object" || !Array.isArray((input as ExternalRequestInput).people)) {
    throw new Error("La solicitud no es válida.");
  }
  const people = (input as ExternalRequestInput).people;
  if (people.length < 1 || people.length > options.maxPeople) throw new Error("La cantidad de colaboradores no es válida.");
  const allowed = new Set(options.availableProducts);
  const normalized = people.map(person => {
    const fullName = typeof person.fullName === "string" ? person.fullName.trim() : "";
    if (!fullName || !Array.isArray(person.companies) || person.companies.length < 1) {
      throw new Error("El nombre, correo y cargo son obligatorios.");
    }
    const companies = person.companies.map(line => {
      const email = typeof line.email === "string" ? normalizeEmail(line.email) : "";
      const position = typeof line.position === "string" ? line.position.trim() : "";
      if (!email || !position || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error("El nombre, correo y cargo son obligatorios.");
      }
      if (!options.companyIds.has(line.companyId)) throw new Error("La empresa seleccionada no está disponible.");
      if (!Array.isArray(line.products) || line.products.length < 1 || line.products.some(product => !allowed.has(product))) {
        throw new Error("El producto solicitado no está disponible.");
      }
      return {
        companyId: line.companyId,
        email,
        position,
        ...(line.phone?.trim() ? { phone: line.phone.trim() } : {}),
        ...(line.extension?.trim() ? { extension: line.extension.trim() } : {}),
        products: [...new Set(line.products)],
      };
    });
    return { fullName, companies };
  });
  return { people: normalized };
}
