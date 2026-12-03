const internalErrorPattern = /failed query|params:|insert into|select .* from|update .* set|delete from/i;

export function toPublicExternalRequestError(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : "";
  if (!message) return fallback;
  return internalErrorPattern.test(message)
    ? "No se pudo procesar la solicitud. Intenta nuevamente."
    : message;
}
