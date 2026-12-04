"use server";

import { revalidatePath } from "next/cache";
import {
  createCatalog,
  createCompany,
  deleteCatalog,
  deleteCompany,
  getCollaboratorData,
  getSignatureSettings,
  getExternalRequestSettings,
  createExternalRequestLink,
  requireSignatureAdmin,
  SignatureError,
  updateSignatureSettings,
  updateExternalRequestSettings,
  updateCompanyColor,
  type CatalogKind,
} from "@/modules/signatures";

export type SignatureSettingsActionState = { ok?: boolean; error?: string };
export type ExternalRequestLinkActionState = SignatureSettingsActionState & { formToken?: string };
export type DirectoryActionState = SignatureSettingsActionState & {
  company?: Awaited<ReturnType<typeof createCompany>>;
  catalog?: Awaited<ReturnType<typeof createCatalog>>;
};

export async function updateExternalRequestSettingsAction(
  _previous: SignatureSettingsActionState,
  formData: FormData,
): Promise<SignatureSettingsActionState> {
  try {
    const scope = await requireSignatureAdmin();
    await updateExternalRequestSettings(scope, {
      enabled: formData.get("externalRequestsEnabled") === "on",
      verificationRequired: formData.get("verificationRequired") === "on",
      authorizedDomainsOnly: formData.get("authorizedDomainsOnly") === "on",
      trackingEnabled: formData.get("trackingEnabled") === "on",
      adminEmailNotifications: formData.get("adminEmailNotifications") === "on",
      requesterEmailNotifications: formData.get("requesterEmailNotifications") === "on",
      collaboratorEmailNotifications: formData.get("collaboratorEmailNotifications") === "on",
      authorizedDomains: String(formData.get("authorizedDomains") ?? "").split(/[,\n]/).map(value => value.trim()).filter(Boolean),
      availableProducts: [
        ...(formData.get("allowSignature") === "on" ? ["signature"] : []),
        ...(formData.get("allowProfile") === "on" ? ["profile"] : []),
      ],
      defaultDeliveryDestination: String(formData.get("defaultDeliveryDestination") ?? "requester"),
    });
    revalidatePath("/utilities/signatures/settings");
    return { ok: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo guardar la configuración de solicitudes." };
  }
}

export async function createExternalRequestLinkAction(
  _previous: ExternalRequestLinkActionState,
  _formData: FormData,
): Promise<ExternalRequestLinkActionState> {
  try {
    void _previous;
    void _formData;
    const formToken = await createExternalRequestLink(await requireSignatureAdmin());
    return { ok: true, formToken };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo crear la liga." };
  }
}

export async function updateSignatureSettingsAction(
  _previous: SignatureSettingsActionState,
  formData: FormData,
): Promise<SignatureSettingsActionState> {
  try {
    const scope = await requireSignatureAdmin();
    await updateSignatureSettings(scope, {
      defaultDeliveryMode: String(formData.get("defaultDeliveryMode") ?? ""),
      defaultChannel: String(formData.get("defaultChannel") ?? ""),
      maxBatchSize: Number(formData.get("maxBatchSize") ?? 0),
    });
    revalidatePath("/utilities/signatures/settings");
    return { ok: true };
  } catch (error) {
    return { error: error instanceof SignatureError || error instanceof Error ? error.message : "No se pudo guardar la configuración." };
  }
}

export async function readSignatureSettings() {
  return getSignatureSettings(await requireSignatureAdmin());
}

export async function readSignatureDirectorySettings() {
  const scope = await requireSignatureAdmin();
  const [settings, externalRequestSettings, directory] = await Promise.all([getSignatureSettings(scope), getExternalRequestSettings(scope), getCollaboratorData(scope)]);
  return { settings, externalRequestSettings, ...directory };
}

export async function createCatalogSettingsAction(
  _previous: DirectoryActionState,
  formData: FormData,
): Promise<DirectoryActionState> {
  try {
    const kind = String(formData.get("kind"));
    const name = String(formData.get("name"));
    if (!["position", "department"].includes(kind)) throw new SignatureError(400, "Catálogo no válido.");
    const data = await createCatalog(await requireSignatureAdmin(), kind as CatalogKind, name);
    revalidatePath("/utilities/signatures/settings");
    revalidatePath("/utilities/signatures/collaborators");
    return { ok: true, catalog: data };
  } catch (error) {
    return { error: error instanceof SignatureError || error instanceof Error ? error.message : "No se pudo guardar el catálogo." };
  }
}

export async function createCompanySettingsAction(
  _previous: DirectoryActionState,
  formData: FormData,
): Promise<DirectoryActionState> {
  try {
    const data = await createCompany(await requireSignatureAdmin(), {
      code: String(formData.get("code") ?? ""),
      name: String(formData.get("name") ?? ""),
      color: String(formData.get("color") ?? ""),
    });
    revalidatePath("/utilities/signatures/settings");
    revalidatePath("/utilities/signatures/collaborators");
    return { ok: true, company: data };
  } catch (error) {
    return { error: error instanceof SignatureError || error instanceof Error ? error.message : "No se pudo guardar la empresa." };
  }
}

export async function deleteCompanySettingsAction(companyId: string): Promise<SignatureSettingsActionState> {
  try {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(companyId)) {
      throw new SignatureError(400, "La empresa no es válida.");
    }
    await deleteCompany(await requireSignatureAdmin(), companyId);
    revalidatePath("/utilities/signatures/settings");
    revalidatePath("/utilities/signatures/collaborators");
    return { ok: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo eliminar la empresa." };
  }
}

export async function deleteCatalogSettingsAction(kind: string, id: string): Promise<SignatureSettingsActionState> {
  try {
    if (!["position", "department"].includes(kind)) throw new SignatureError(400, "Catálogo no válido.");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new SignatureError(400, "El valor del catálogo no es válido.");
    }
    await deleteCatalog(await requireSignatureAdmin(), kind as CatalogKind, id);
    revalidatePath("/utilities/signatures/settings");
    revalidatePath("/utilities/signatures/collaborators");
    return { ok: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo eliminar el valor del catálogo." };
  }
}

export async function updateCompanyColorSettingsAction(
  _previous: DirectoryActionState,
  formData: FormData,
): Promise<DirectoryActionState> {
  try {
    const companyId = String(formData.get("companyId") ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(companyId)) {
      throw new SignatureError(400, "La empresa no es válida.");
    }
    const company = await updateCompanyColor(await requireSignatureAdmin(), companyId, String(formData.get("color") ?? ""));
    revalidatePath("/utilities/signatures/settings");
    revalidatePath("/utilities/signatures/collaborators");
    return { ok: true, company };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo guardar el color." };
  }
}
