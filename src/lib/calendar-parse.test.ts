import { describe, expect, it } from "vitest";
import { normalizeCalendarUrl, parseBusy } from "./calendar-parse";

const wrap = (events: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//test//PL\r\n${events}END:VCALENDAR\r\n`;
const from = new Date("2026-11-01T00:00:00Z");
const to = new Date("2026-12-01T00:00:00Z");

describe("parseBusy", () => {
  it("zwykłe wydarzenie w UTC i ze strefą Europe/Warsaw", () => {
    const busy = parseBusy(
      wrap(
        "BEGIN:VEVENT\r\nUID:a\r\nDTSTART:20261105T150000Z\r\nDTEND:20261105T160000Z\r\nSUMMARY:Dentysta\r\nEND:VEVENT\r\n" +
          "BEGIN:VEVENT\r\nUID:b\r\nDTSTART;TZID=Europe/Warsaw:20261106T100000\r\nDTEND;TZID=Europe/Warsaw:20261106T113000\r\nEND:VEVENT\r\n",
      ),
      from,
      to,
    );
    expect(busy).toEqual([
      { s: "2026-11-05T15:00:00.000Z", e: "2026-11-05T16:00:00.000Z" },
      { s: "2026-11-06T09:00:00.000Z", e: "2026-11-06T10:30:00.000Z" }, // listopad: UTC+1
    ]);
  });

  it("wydarzenie cykliczne co tydzień rozwija się w zakresie", () => {
    const busy = parseBusy(
      wrap("BEGIN:VEVENT\r\nUID:c\r\nDTSTART:20261102T170000Z\r\nDTEND:20261102T180000Z\r\nRRULE:FREQ=WEEKLY;COUNT=10\r\nEND:VEVENT\r\n"),
      from,
      to,
    );
    expect(busy.map((b) => b.s.slice(0, 10))).toEqual(["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]);
  });

  it("całodniowe blokuje całą dobę w czasie polskim; wolne (TRANSPARENT) i odwołane pomijamy", () => {
    const busy = parseBusy(
      wrap(
        "BEGIN:VEVENT\r\nUID:d\r\nDTSTART;VALUE=DATE:20261110\r\nDTEND;VALUE=DATE:20261112\r\nSUMMARY:Urlop\r\nEND:VEVENT\r\n" +
          "BEGIN:VEVENT\r\nUID:e\r\nDTSTART;VALUE=DATE:20261115\r\nDTEND;VALUE=DATE:20261116\r\nTRANSP:TRANSPARENT\r\nEND:VEVENT\r\n" +
          "BEGIN:VEVENT\r\nUID:f\r\nDTSTART:20261120T100000Z\r\nDTEND:20261120T110000Z\r\nSTATUS:CANCELLED\r\nEND:VEVENT\r\n",
      ),
      from,
      to,
    );
    expect(busy).toEqual([{ s: "2026-11-09T23:00:00.000Z", e: "2026-11-11T23:00:00.000Z" }]);
  });

  it("uszkodzony plik nie rzuca wyjątku dla pozostałych wydarzeń", () => {
    expect(() => parseBusy("to nie jest kalendarz", from, to)).not.toThrow();
  });
});

describe("normalizeCalendarUrl", () => {
  it("webcal → https, inne schematy odrzucone", () => {
    expect(normalizeCalendarUrl("webcal://p01-caldav.icloud.com/published/2/abc")).toBe("https://p01-caldav.icloud.com/published/2/abc");
    expect(normalizeCalendarUrl(" https://calendar.google.com/calendar/ical/x/private-y/basic.ics ")).toBe(
      "https://calendar.google.com/calendar/ical/x/private-y/basic.ics",
    );
    expect(normalizeCalendarUrl("http://example.com/a.ics")).toBeNull();
    expect(normalizeCalendarUrl("file:///etc/passwd")).toBeNull();
    expect(normalizeCalendarUrl("https://user:pass@example.com/a.ics")).toBeNull();
  });
});
