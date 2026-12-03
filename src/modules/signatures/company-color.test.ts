import { describe, expect, it } from "vitest";
import { getCompanyBadgeStyle } from "./company-color";

function luminance(hex: string) {
  const channels = [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

describe("company badge colors", () => {
  it.each(["#000000", "#FFFFFF", "#888888", "#E65313", "#008080", "#00FF00", "#0000FF"])("uses readable text on %s", background => {
    const style = getCompanyBadgeStyle(background);
    expect(style?.backgroundColor).toBe(background);
    const first = luminance(background), second = luminance(style!.color);
    expect((Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  it("preserves neutral styling for missing or invalid colors", () => {
    for (const value of [undefined, null, "", "red", "#123", "url(evil)", "#12345678"]) {
      expect(getCompanyBadgeStyle(value)).toBeUndefined();
    }
  });
});
