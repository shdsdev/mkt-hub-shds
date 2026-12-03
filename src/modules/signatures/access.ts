import { SignatureError } from "./errors";
import type { AdminScope } from "./asset-types";

type SignatureUser = {
  id: string;
  profile: { organizationId: string; role: string; status: string };
};

export function authorizeSignatureUser(user: SignatureUser | undefined): AdminScope {
  if (!user) throw new SignatureError(401, "Inicia sesión para acceder.");
  if (user.profile.role !== "ADMIN" || user.profile.status !== "active") {
    throw new SignatureError(403, "No tienes permiso para administrar firmas.");
  }
  return { userId: user.id, organizationId: user.profile.organizationId };
}

export async function requireSignatureAdmin(): Promise<AdminScope> {
  const { getCurrentUser } = await import("@/modules/auth");
  return authorizeSignatureUser(await getCurrentUser());
}
