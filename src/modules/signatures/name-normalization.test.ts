import { describe, expect, it } from "vitest";
import { composeFullName, normalizePersonName } from "./name-normalization";

describe("signature collaborator name normalization", () => {
  it("capitalizes every word while preserving accents", () => {
    expect(normalizePersonName("  javier   enriquez  reyes ")).toBe("Javier Enriquez Reyes");
    expect(normalizePersonName("áNGELA   pérez")).toBe("Ángela Pérez");
  });

  it("composes a full name without an empty maternal surname", () => {
    expect(composeFullName("Javier", "Enriquez", "Reyes")).toBe("Javier Enriquez Reyes");
    expect(composeFullName("Javier", "Enriquez", "")).toBe("Javier Enriquez");
  });

  it("normalizes each split name independently", () => {
    expect(composeFullName(" javier ", " enriquez ", " reyes ")).toBe("Javier Enriquez Reyes");
  });
});
