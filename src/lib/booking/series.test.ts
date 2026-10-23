import { describe, expect, it } from "vitest";
import { packagePrice } from "./pricing";
import { splitByAvailability, weeklyStarts } from "./series";

describe("weeklyStarts", () => {
  it("ta sama godzina czasu polskiego co tydzień, także przez zmianę czasu (25.10.2026)", () => {
    // 14.10 17:00 = 15:00 UTC (lato); 28.10 17:00 = 16:00 UTC (zima)
    expect(weeklyStarts("2026-10-14T15:00:00.000Z", 3)).toEqual([
      "2026-10-14T15:00:00.000Z",
      "2026-10-21T15:00:00.000Z",
      "2026-10-28T16:00:00.000Z",
    ]);
  });
});

describe("splitByAvailability", () => {
  it("pomija zajęte tygodnie", () => {
    const starts = ["a", "b", "c"];
    expect(splitByAvailability(starts, new Set(["a", "c"]))).toEqual({ available: ["a", "c"], skipped: ["b"] });
  });
});

describe("packagePrice", () => {
  const o = { price_45: null, price_60: 7777, price_90: null, package4_discount_pct: 5, package8_discount_pct: 10 };
  it("N × cena − rabat, zaokrąglone do grosza (jak w bazie)", () => {
    expect(packagePrice(o, 60, 8)).toBe(55994);
    expect(packagePrice(o, 60, 4)).toBe(29553);
    expect(packagePrice(o, 45, 4)).toBeNull();
  });
});
