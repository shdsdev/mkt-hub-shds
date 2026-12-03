import type { Product } from "./types";

export type SelectionCollaborator = {
  id: string;
  companyId: string;
  active: boolean;
  fullName: string;
  email: string;
  employeeNumber?: string;
  phone?: string | null;
  position?: string;
  department?: string;
};

export type GenerationSelectionInput = {
  companyId: string;
  collaboratorIds: string[];
  products: readonly Product[];
  collaborators: SelectionCollaborator[];
  templates: Record<Product, boolean>;
  maxBatchSize: number;
};

export type GenerationSelectionValidation =
  | { ok: true; value: GenerationSelectionInput }
  | { ok: false; issues: string[] };

export type GenerationConfirmation = {
  deliveryMode: "manual" | "automatic";
  channel: "email" | "whatsapp";
  acknowledgedAutomaticEmail: boolean;
};

export function validateGenerationConfirmation(input: GenerationConfirmation): { ok: true } | { ok: false; issues: string[] } {
  const issues: string[] = [];
  if (input.deliveryMode === "automatic" && input.channel !== "email") issues.push("El envío automático solo está disponible por correo.");
  if (input.deliveryMode === "automatic" && !input.acknowledgedAutomaticEmail) issues.push("Confirma explícitamente el envío automático por correo.");
  return issues.length ? { ok: false, issues } : { ok: true };
}

export function buildGenerationSnapshot(input: GenerationSelectionInput) {
  const valid = validateGenerationSelection(input);
  if (!valid.ok) throw new Error(valid.issues.join(" "));
  return {
    companyId: input.companyId,
    collaboratorIds: [...input.collaboratorIds],
    products: [...input.products],
    collaborators: input.collaborators
      .filter(person => input.collaboratorIds.includes(person.id))
      .map(({ id, fullName, email, companyId, active, employeeNumber, phone, position, department }) => ({ id, fullName, email, companyId, active, employeeNumber, phone, position, department })),
    expectedArtifactCount: input.collaboratorIds.length * input.products.length,
    createdAt: new Date().toISOString(),
  };
}

export function validateGenerationSelection(input: GenerationSelectionInput): GenerationSelectionValidation {
  const issues: string[] = [];
  if (!input.companyId) issues.push("Selecciona una empresa.");
  if (!input.collaboratorIds.length) issues.push("Selecciona al menos un colaborador.");
  if (input.collaboratorIds.length > input.maxBatchSize) issues.push(`El lote no puede superar ${input.maxBatchSize} colaboradores.`);
  if (!input.products.length) issues.push("Selecciona al menos un producto.");
  for (const product of input.products) if (!input.templates[product]) issues.push(`No hay una plantilla publicada para ${product}.`);
  const selected = new Set(input.collaboratorIds);
  const eligible = input.collaborators.filter(person => selected.has(person.id) && person.companyId === input.companyId && person.active);
  if (eligible.length !== selected.size) issues.push("Solo se pueden seleccionar colaboradores activos de la empresa elegida.");
  return issues.length ? { ok: false, issues } : { ok: true, value: input };
}
