import { describe, expect, it } from "vitest";
import { lessonPrice, offeredDurations } from "./pricing";

const offering = { price_45: 6000, price_60: 8000, price_90: null };

describe("pricing", () => {
  it("długości z ceną", () => {
    expect(offeredDurations(offering)).toEqual([45, 60]);
  });

  it("pojedyncza lekcja = cena z oferty", () => {
    expect(lessonPrice(offering, 60, "single", null)).toBe(8000);
    expect(lessonPrice(offering, 90, "single", null)).toBeNull();
  });

  it("lekcja próbna: procent ceny, darmowa = 0, brak oferty próbnej = null", () => {
    expect(lessonPrice(offering, 60, "trial", 50)).toBe(4000);
    expect(lessonPrice(offering, 45, "trial", 0)).toBe(0);
    expect(lessonPrice(offering, 60, "trial", null)).toBeNull();
    expect(lessonPrice({ ...offering, price_60: 7999 }, 60, "trial", 50)).toBe(4000); // zaokrąglenie do grosza
  });
});
