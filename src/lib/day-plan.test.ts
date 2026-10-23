import { describe, expect, it } from "vitest";
import { axisRange, prepNotes } from "./day-plan";

describe("axisRange", () => {
  it("pusty dzień: 8–20", () => {
    expect(axisRange([])).toEqual({ firstHour: 8, lastHour: 20 });
  });
  it("godzina zapasu przed i po, co najmniej 6 godzin", () => {
    expect(axisRange([15 * 60, 19 * 60])).toEqual({ firstHour: 14, lastHour: 20 });
    expect(axisRange([16 * 60 + 30, 17 * 60 + 30])).toEqual({ firstHour: 15, lastHour: 21 });
  });
  it("nie wychodzi poza dobę", () => {
    expect(axisRange([0, 1440])).toEqual({ firstHour: 0, lastHour: 24 });
    expect(axisRange([22 * 60, 23 * 60 + 30])).toEqual({ firstHour: 18, lastHour: 24 });
  });
});

describe("prepNotes", () => {
  it("kolejność i pomijanie pustych", () => {
    expect(
      prepNotes({
        bookingNotes: "Sprawdzian w piątek",
        goals: "  ",
        studentNotes: null,
        lastNote: { topic: "Ułamki", homework: "Str. 12", to_improve: null },
        privateNote: null,
      }),
    ).toEqual([
      { label: "Wiadomość przy rezerwacji", text: "Sprawdzian w piątek" },
      { label: "Praca domowa z ostatniej lekcji", text: "Str. 12" },
      { label: "Ostatni temat", text: "Ułamki" },
    ]);
  });
});
