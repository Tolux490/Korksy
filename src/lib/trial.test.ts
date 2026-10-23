import { describe, expect, it } from "vitest";
import { trialLabel } from "./trial";

describe("trialLabel", () => {
  it("pokazuje kwotę zamiast samego procentu", () => {
    const nb = (s: string | null) => s?.replace(/\s/g, " ");
    expect(trialLabel(null, 6500)).toBeNull();
    expect(trialLabel(0, 6500)).toBe("Pierwsza lekcja próbna gratis");
    expect(nb(trialLabel(100, 6500))).toBe("Lekcja próbna: od 65,00 zł (bez zniżki)");
    expect(nb(trialLabel(50, 6500))).toBe("Lekcja próbna za pół ceny: od 32,50 zł");
    expect(nb(trialLabel(70, 10000))).toBe("Lekcja próbna −30%: od 70,00 zł");
  });
});
