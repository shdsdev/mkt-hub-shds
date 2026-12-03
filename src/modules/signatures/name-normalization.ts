function capitalizeWord(word: string): string {
  const normalized = word.toLocaleLowerCase();
  const first = normalized.charAt(0);
  return first ? first.toLocaleUpperCase() + normalized.slice(first.length) : "";
}

export function normalizePersonName(value: string): string {
  return value.trim().split(/\s+/u).filter(Boolean).map(capitalizeWord).join(" ");
}

export function composeFullName(
  givenName: string,
  paternalSurname: string,
  maternalSurname?: string | null,
): string {
  return [givenName, paternalSurname, maternalSurname ?? ""]
    .map(normalizePersonName)
    .filter(Boolean)
    .join(" ");
}
