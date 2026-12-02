import { describe, expect, it } from "vitest";
import { classifyExternalRequestMatch } from "./external-request-review";

describe("external request matching", () => {
  it("suggests an exact email match without auto-linking it", () => {
    expect(classifyExternalRequestMatch("ana@empresa.com", [
      { id: "one", email: "ana@empresa.com" },
      { id: "two", email: "other@empresa.com" },
    ])).toEqual({ kind: "suggestion", candidates: ["one"] });
  });

  it("keeps ambiguous matches unresolved", () => {
    expect(classifyExternalRequestMatch("ana@empresa.com", [
      { id: "one", email: "ana@empresa.com" },
      { id: "two", email: "ana@empresa.com" },
    ])).toEqual({ kind: "ambiguous", candidates: ["one", "two"] });
  });
});
