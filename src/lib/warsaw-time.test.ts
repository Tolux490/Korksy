import { describe, expect, it } from "vitest";
import { addDays, isoWeekday, mondayOf, toWarsaw, warsawToUtc } from "./warsaw-time";

describe("warsawToUtc", () => {
  it("zimą Polska = UTC+1, latem UTC+2", () => {
    expect(warsawToUtc("2026-01-15", 17 * 60)?.toISOString()).toBe("2026-01-15T16:00:00.000Z");
    expect(warsawToUtc("2026-07-15", 17 * 60)?.toISOString()).toBe("2026-07-15T15:00:00.000Z");
  });

  it("dzień przejścia na czas letni (29.03.2026): 02:30 nie istnieje, 03:00 = 01:00 UTC", () => {
    expect(warsawToUtc("2026-03-29", 2 * 60 + 30)).toBeNull();
    expect(warsawToUtc("2026-03-29", 3 * 60)?.toISOString()).toBe("2026-03-29T01:00:00.000Z");
    expect(warsawToUtc("2026-03-29", 1 * 60 + 30)?.toISOString()).toBe("2026-03-29T00:30:00.000Z");
    expect(warsawToUtc("2026-03-29", 17 * 60)?.toISOString()).toBe("2026-03-29T15:00:00.000Z");
  });

  it("dzień powrotu na czas zimowy (25.10.2026): 17:00 = 16:00 UTC, podwójna 02:30 = pierwsze wystąpienie", () => {
    expect(warsawToUtc("2026-10-25", 17 * 60)?.toISOString()).toBe("2026-10-25T16:00:00.000Z");
    expect(warsawToUtc("2026-10-25", 2 * 60 + 30)?.toISOString()).toBe("2026-10-25T00:30:00.000Z");
  });

  it("jest odwrotnością toWarsaw", () => {
    const utc = warsawToUtc("2026-10-24", 23 * 60 + 45)!;
    expect(toWarsaw(utc)).toEqual({ date: "2026-10-24", time: "23:45", minutes: 23 * 60 + 45 });
  });
});

describe("daty", () => {
  it("addDays przechodzi przez koniec miesiąca i roku", () => {
    expect(addDays("2026-10-31", 1)).toBe("2026-11-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("isoWeekday i mondayOf", () => {
    expect(isoWeekday("2026-09-28")).toBe(1); // poniedziałek
    expect(isoWeekday("2026-10-04")).toBe(7); // niedziela
    expect(mondayOf("2026-10-04")).toBe("2026-09-28");
    expect(mondayOf("2026-09-28")).toBe("2026-09-28");
  });
});
