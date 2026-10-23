import { describe, expect, it } from "vitest";
import cases from "../../tests/fixtures/contact-info.json";
import { findContactInfo } from "./contact-info";

describe("findContactInfo (TS)", () => {
  for (const { text, kind } of cases) {
    it(`${kind ?? "brak"}: ${text}`, () => {
      expect(findContactInfo(text)).toBe(kind);
    });
  }

  it("puste wartości", () => {
    expect(findContactInfo(null)).toBeNull();
    expect(findContactInfo("")).toBeNull();
  });
});
