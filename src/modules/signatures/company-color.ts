export function isCompanyColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export function getCompanyBadgeStyle(color?: string | null) {
  if (!isCompanyColor(color)) return undefined;
  const channels = [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return {
    backgroundColor: color,
    borderColor: color,
    color: luminance > 0.179 ? "#000000" : "#FFFFFF",
  };
}
