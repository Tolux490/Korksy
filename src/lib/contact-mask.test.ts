import { describe, expect, it } from "vitest";
import cases from "../../tests/fixtures/contact-info.json";
import { findContactInfo, MASK_TEXT, maskContactInfo } from "./contact-info";

describe("maskContactInfo", () => {
  for (const { text, kind } of cases) {
    it(`${kind ? "ukrywa" : "zostawia"}: ${text}`, () => {
      const result = maskContactInfo(text);
      expect(result.masked).toBe(kind !== null);
      if (kind) {
        expect(result.text).toContain(MASK_TEXT);
        // po zamaskowaniu nie zostaje nic, co wygląda na kontakt
        expect(findContactInfo(result.text.replaceAll(MASK_TEXT, ""))).toBeNull();
      } else {
        expect(result.text).toBe(text);
      }
    });
  }

  it("zostawia resztę wiadomości", () => {
    expect(maskContactInfo("Dzień dobry, mój numer 600 700 800, proszę o kontakt").text).toBe(
      `Dzień dobry, mój numer ${MASK_TEXT}, proszę o kontakt`,
    );
  });

  it("ukrywa nazwę konta po słowie-kluczu", () => {
    expect(maskContactInfo("mam insta @anna.korepetycje").text).toBe(`mam ${MASK_TEXT}`);
  });

  it("kilka kontaktów obok siebie → jeden znacznik", () => {
    expect(maskContactInfo("600700800, jan@wp.pl").text).toBe(MASK_TEXT);
  });
});
