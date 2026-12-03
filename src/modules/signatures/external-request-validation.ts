import type { ExternalRequestProduct } from "./external-request-types";
import { normalizeEmail } from "./external-request-verification";
import { composeFullName, normalizePersonName } from "./name-normalization";

export type ExternalRequestLineInput = {
  companyId: string;
  email: string;
  position: string;
  phone?: string | null;
  extension?: string | null;
  products: ExternalRequestProduct[];
};

export type ExternalRequestPersonInput = {
  givenName?: string;
  paternalSurname?: string;
  maternalSurname?: string | null;
  fullName?: string;
  companies: ExternalRequestLineInput[];
};

type ValidatedExternalRequestPerson = {
  givenName?: string;
  paternalSurname?: string;
  maternalSurname?: string | null;
  fullName: string;
  companies: ExternalRequestLineInput[];
};

export type ExternalRequestInput = {
  people: ValidatedExternalRequestPerson[];
};

export function validateExternalRequestInput(
  input: unknown,
  options: { companyIds: Set<string>; availableProducts: ExternalRequestProduct[]; maxPeople: number },
): ExternalRequestInput {
  if (!input || typeof input !== "object" || !Array.isArray((input as { people?: unknown }).people)) {
    throw new Error("La solicitud no es válida.");
  }
  const people = (input as { people: ExternalRequestPersonInput[] }).people;
  if (people.length < 1 || people.length > options.maxPeople) throw new Error("La cantidad de colaboradores no es válida.");
  const allowed = new Set(options.availableProducts);
  const normalized = people.map(person => {
    const hasSplitName = [person.givenName, person.paternalSurname, person.maternalSurname]
      .some(value => value !== undefined && value !== null);
    const givenName = hasSplitName ? normalizePersonName(typeof person.givenName === "string" ? person.givenName : "") : undefined;
    const paternalSurname = hasSplitName ? normalizePersonName(typeof person.paternalSurname === "string" ? person.paternalSurname : "") : undefined;
    const maternalSurname = hasSplitName ? normalizePersonName(typeof person.maternalSurname === "string" ? person.maternalSurname : "") || null : undefined;
    const fullName = hasSplitName
      ? composeFullName(givenName ?? "", paternalSurname ?? "", maternalSurname)
      : typeof person.fullName === "string" ? person.fullName.trim() : "";
    if (!fullName || (hasSplitName && (!givenName || !paternalSurname)) || !Array.isArray(person.companies) || person.companies.length < 1) {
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
    return { givenName, paternalSurname, maternalSurname, fullName, companies };
  });
  return { people: normalized };
}
