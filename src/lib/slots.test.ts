import { describe, expect, it } from "vitest";
import { dayRanges, generateSlots, nextAvailableSlot, slotAt, type SlotInputs } from "./slots";
import { toWarsaw } from "./warsaw-time";

// Poniedziałek 5.10.2026 (czas letni, UTC+2). "now" daleko wcześniej, żeby wyprzedzenie nie przeszkadzało.
const MONDAY = "2026-10-05";
const NOW = new Date("2026-10-01T08:00:00Z");

const base: SlotInputs = {
  settings: { buffer_min: 0, min_notice_h: 12, max_horizon_days: 56, slot_step_min: 30 },
  rules: [{ weekday: 1, start: "16:00", end: "18:00" }],
  exceptions: [],
  busy: [],
};

/** Starty slotów jako czas polski "HH:MM" — czytelniej w asercjach. */
function times(inputs: SlotInputs, opts: Partial<{ durationMin: number; date: string; now: Date }> = {}) {
  const date = opts.date ?? MONDAY;
  const [day] = generateSlots(inputs, { durationMin: opts.durationMin ?? 60, fromDate: date, toDate: date, now: opts.now ?? NOW });
  return day.slots.map((iso) => toWarsaw(new Date(iso)).time);
}

describe("generateSlots — podstawy", () => {
  it("dzieli grafik na sloty wg kroku; lekcja mieści się w całości", () => {
    expect(times(base)).toEqual(["16:00", "16:30", "17:00"]);
  });

  it("zwraca czas UTC (w październiku Polska = UTC+2)", () => {
    const [day] = generateSlots(base, { durationMin: 60, fromDate: MONDAY, toDate: MONDAY, now: NOW });
    expect(day.slots[0]).toBe("2026-10-05T14:00:00.000Z");
  });

  it("długość lekcji: 90 min w oknie 2 h daje dwa starty, 45 min — trzy (17:30 + 45 min wychodzi poza okno)", () => {
    expect(times(base, { durationMin: 90 })).toEqual(["16:00", "16:30"]);
    expect(times(base, { durationMin: 45 })).toEqual(["16:00", "16:30", "17:00"]);
  });

  it("krok 15 min", () => {
    const inputs = { ...base, settings: { ...base.settings, slot_step_min: 15 } };
    expect(times(inputs)).toEqual(["16:00", "16:15", "16:30", "16:45", "17:00"]);
  });

  it("kilka przedziałów w dniu i dzień bez grafiku", () => {
    const inputs = { ...base, rules: [...base.rules, { weekday: 1, start: "09:00", end: "10:00" }] };
    expect(times(inputs)).toEqual(["09:00", "16:00", "16:30", "17:00"]);
    expect(times(base, { date: "2026-10-06" })).toEqual([]);
  });
});

describe("generateSlots — wyjątki", () => {
  it("urlop (blokada całego dnia)", () => {
    const inputs: SlotInputs = { ...base, exceptions: [{ date: MONDAY, type: "blocked", start: null, end: null }] };
    expect(times(inputs)).toEqual([]);
  });

  it("blokada części godzin", () => {
    const inputs: SlotInputs = { ...base, exceptions: [{ date: MONDAY, type: "blocked", start: "16:30", end: "17:00" }] };
    expect(times(inputs)).toEqual(["17:00"]);
  });

  it("dodatkowe godziny w dniu bez grafiku i łączenie z grafikiem", () => {
    const extraSat: SlotInputs = { ...base, exceptions: [{ date: "2026-10-10", type: "extra", start: "10:00", end: "11:00" }] };
    expect(times(extraSat, { date: "2026-10-10" })).toEqual(["10:00"]);
    const extended: SlotInputs = { ...base, exceptions: [{ date: MONDAY, type: "extra", start: "18:00", end: "19:00" }] };
    expect(times(extended)).toEqual(["16:00", "16:30", "17:00", "17:30", "18:00"]);
  });

  it("wyjątek z innego dnia nie ma wpływu", () => {
    const inputs: SlotInputs = { ...base, exceptions: [{ date: "2026-10-12", type: "blocked", start: null, end: null }] };
    expect(times(inputs)).toEqual(["16:00", "16:30", "17:00"]);
  });

  it("dayRanges scala nachodzące przedziały", () => {
    const rules = [
      { weekday: 1, start: "16:00", end: "18:00" },
      { weekday: 1, start: "17:30", end: "19:00" },
    ];
    expect(dayRanges(MONDAY, rules, [])).toEqual([[960, 1140]]);
  });
});

describe("generateSlots — zajęte terminy", () => {
  const lesson = { start: "2026-10-05T14:30:00Z", end: "2026-10-05T15:30:00Z" }; // 16:30–17:30

  it("usuwa sloty nachodzące na lekcję", () => {
    expect(times({ ...base, busy: [lesson] })).toEqual([]);
    const late = { start: "2026-10-05T15:00:00Z", end: "2026-10-05T16:00:00Z" }; // 17:00–18:00
    expect(times({ ...base, busy: [late] })).toEqual(["16:00"]);
  });

  it("bufor przed i po lekcji", () => {
    const late = { start: "2026-10-05T15:00:00Z", end: "2026-10-05T16:00:00Z" }; // 17:00–18:00
    const buffered = { ...base, settings: { ...base.settings, buffer_min: 15 }, busy: [late] };
    expect(times(buffered)).toEqual([]); // 16:00–17:00 + 15 min bufora wchodzi na 17:00
    const early = { start: "2026-10-05T14:00:00Z", end: "2026-10-05T14:30:00Z" }; // 16:00–16:30
    const buffered2 = { ...base, settings: { ...base.settings, buffer_min: 30 }, busy: [early] };
    expect(times(buffered2)).toEqual(["17:00"]);
  });
});

describe("generateSlots — wyprzedzenie i horyzont", () => {
  it("minimalne wyprzedzenie (12 h)", () => {
    // teraz: poniedziałek 04:30 czasu polskiego → najwcześniej 16:30
    expect(times(base, { now: new Date("2026-10-05T02:30:00Z") })).toEqual(["16:30", "17:00"]);
  });

  it("maksymalny horyzont", () => {
    const short = { ...base, settings: { ...base.settings, max_horizon_days: 3 } };
    expect(times(short)).toEqual([]);
  });
});

describe("generateSlots — zmiana czasu", () => {
  it("niedziela 29.03.2026: 17:00 czasu polskiego to 15:00 UTC (czas letni)", () => {
    const sunday: SlotInputs = { ...base, rules: [{ weekday: 7, start: "17:00", end: "18:00" }] };
    const [day] = generateSlots(sunday, {
      durationMin: 60,
      fromDate: "2026-03-29",
      toDate: "2026-03-29",
      now: new Date("2026-03-01T00:00:00Z"),
    });
    expect(day.slots).toEqual(["2026-03-29T15:00:00.000Z"]);
  });

  it("niedziela 25.10.2026: 17:00 czasu polskiego to 16:00 UTC (czas zimowy)", () => {
    const sunday: SlotInputs = { ...base, rules: [{ weekday: 7, start: "17:00", end: "18:00" }] };
    const [day] = generateSlots(sunday, { durationMin: 60, fromDate: "2026-10-25", toDate: "2026-10-25", now: NOW });
    expect(day.slots).toEqual(["2026-10-25T16:00:00.000Z"]);
  });
});

describe("nextAvailableSlot", () => {
  it("pierwszy wolny termin w zakresie dni", () => {
    expect(nextAvailableSlot(base, { durationMin: 60, fromDate: "2026-10-01", days: 14, now: NOW })).toBe(
      "2026-10-05T14:00:00.000Z",
    );
    expect(nextAvailableSlot(base, { durationMin: 60, fromDate: "2026-10-06", days: 5, now: NOW })).toBeNull();
  });
});

describe("slotAt (filtr Kiedy? w wyszukiwarce)", () => {
  const [day] = generateSlots(base, { durationMin: 60, fromDate: MONDAY, toDate: MONDAY, now: NOW });
  const at = (hour?: number) => {
    const iso = slotAt(day, hour);
    return iso && toWarsaw(new Date(iso)).time;
  };

  it("bez godziny: pierwszy wolny start dnia", () => {
    expect(at()).toBe("16:00");
  });

  it("z godziną: start w tej godzinie czasu polskiego (16 → 16:00, 17 → 17:00), poza grafikiem nic", () => {
    expect(at(16)).toBe("16:00");
    expect(at(17)).toBe("17:00");
    expect(at(18)).toBeNull();
    expect(at(9)).toBeNull();
  });

  it("lekcja 16:00–17:00 zajęta: w godzinie 16 nic (60 min nachodziłoby na nią), o 17 wolne", () => {
    const busy = { ...base, busy: [{ start: "2026-10-05T14:00:00Z", end: "2026-10-05T15:00:00Z" }] };
    const [d] = generateSlots(busy, { durationMin: 60, fromDate: MONDAY, toDate: MONDAY, now: NOW });
    expect(slotAt(d, 16)).toBeNull();
    expect(slotAt(d, 17) && toWarsaw(new Date(slotAt(d, 17)!)).time).toBe("17:00");
  });

  it("brak dnia (np. poza horyzontem): null", () => {
    expect(slotAt(undefined, 16)).toBeNull();
  });
});
