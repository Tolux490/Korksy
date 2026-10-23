import { describe, expect, it } from "vitest";
import { parseRef, ref } from "./ref";

describe("numery L-/P-/S-/Z-/W-", () => {
  it("formatuje", () => {
    expect(ref("lesson", 1042)).toBe("L-1042");
    expect(ref("payment", null)).toBe("");
  });
  it("rozpoznaje zapis wpisany przez człowieka", () => {
    expect(parseRef("L-1042")).toEqual({ kind: "lesson", number: 1042 });
    expect(parseRef(" p1001 ")).toEqual({ kind: "payment", number: 1001 });
    expect(parseRef("#S 7")).toEqual({ kind: "dispute", number: 7 });
    expect(parseRef("1042")).toEqual({ kind: null, number: 1042 });
    expect(parseRef("anna@test.pl")).toBeNull();
    expect(parseRef("X-12")).toBeNull();
  });
});
