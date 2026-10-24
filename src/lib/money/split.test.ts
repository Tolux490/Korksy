import { describe, expect, it } from "vitest";
import { computeSplit, type FeeSettings, formatPLN, introActive, introEndsAt } from "./split";

// cennik z migracji pricing_wallet (settings.fees)
const fees: FeeSettings = {
  free_marketplace: { rate_bps: 1500, fixed_grosze: 0 },
  free_own: { rate_bps: 500, fixed_grosze: 100 },
  pro_marketplace: { rate_bps: 800, fixed_grosze: 0 },
  pro_own: { rate_bps: 0, fixed_grosze: 100 },
};

describe("computeSplit, lekcja 80 zł", () => {
  it("Free, uczeń z marketplace: 12,00 zł / 68,00 zł", () => {
    expect(computeSplit(8000, "free", "marketplace", fees)).toEqual({ platformFee: 1200, tutorNet: 6800 });
  });

  it("Free, własny uczeń: 5,00 zł / 75,00 zł", () => {
    expect(computeSplit(8000, "free", "own", fees)).toEqual({ platformFee: 500, tutorNet: 7500 });
  });

  it("Pro: uczeń z wyszukiwarki 6,40 zł, własny uczeń 1,00 zł", () => {
    expect(computeSplit(8000, "pro", "marketplace", fees)).toEqual({ platformFee: 640, tutorNet: 7360 });
    expect(computeSplit(8000, "pro", "own", fees)).toEqual({ platformFee: 100, tutorNet: 7900 });
  });
});

describe("computeSplit, przypadki brzegowe", () => {
  it("darmowa lekcja próbna: zero dla obu stron", () => {
    expect(computeSplit(0, "free", "marketplace", fees)).toEqual({ platformFee: 0, tutorNet: 0 });
  });

  it("opłata nigdy nie przekracza ceny", () => {
    expect(computeSplit(50, "pro", "own", fees)).toEqual({ platformFee: 50, tutorNet: 0 });
  });

  it("zaokrągla do pełnych groszy, a suma zawsze równa się cenie", () => {
    for (const price of [1, 99, 3333, 4999, 7777, 12345]) {
      for (const plan of ["free", "pro"] as const) {
        for (const source of ["marketplace", "own"] as const) {
          const { platformFee, tutorNet } = computeSplit(price, plan, source, fees);
          expect(Number.isInteger(platformFee)).toBe(true);
          expect(platformFee + tutorNet).toBe(price);
        }
      }
    }
  });

  it("odrzuca kwoty ułamkowe i ujemne", () => {
    expect(() => computeSplit(80.5, "free", "own", fees)).toThrow(RangeError);
    expect(() => computeSplit(-1, "free", "own", fees)).toThrow(RangeError);
  });
});

describe("formatPLN", () => {
  it("formatuje grosze po polsku", () => {
    expect(formatPLN(8000).replace(/\s/g, " ")).toBe("80,00 zł");
  });
});

describe("okres startowy", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  const offer = { days: 30, until: null };

  it("30 dni od publikacji profilu; potem zwykła prowizja", () => {
    expect(introActive("2026-10-20T12:00:00Z", offer, now)).toBe(true);
    expect(introActive("2026-10-01T12:00:00Z", offer, now)).toBe(false);
    expect(introActive(null, offer, now)).toBe(false);
    expect(introEndsAt("2026-10-20T12:00:00Z", offer, now)?.toISOString()).toBe("2026-11-19T12:00:00.000Z");
  });

  it("data startu platformy obejmuje wszystkich, wygrywa późniejszy koniec", () => {
    const launch = { days: 30, until: "2026-12-01T00:00:00Z" };
    expect(introActive("2025-01-01T00:00:00Z", launch, now)).toBe(true);
    expect(introEndsAt("2026-11-05T00:00:00Z", launch, now)?.toISOString()).toBe("2026-12-05T00:00:00.000Z");
  });

  it("w okresie startowym tylko koszt płatności zamiast prowizji", () => {
    const fees = {
      free_marketplace: { rate_bps: 1500, fixed_grosze: 0 },
      free_own: { rate_bps: 500, fixed_grosze: 100 },
      pro_marketplace: { rate_bps: 800, fixed_grosze: 0 },
      pro_own: { rate_bps: 150, fixed_grosze: 100 },
    };
    expect(computeSplit(10000, "free", "marketplace", fees, { rate_bps: 150, fixed_grosze: 100 })).toEqual({ platformFee: 250, tutorNet: 9750 });
    expect(computeSplit(10000, "free", "marketplace", fees)).toEqual({ platformFee: 1500, tutorNet: 8500 });
  });
});
