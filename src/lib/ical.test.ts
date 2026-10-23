import { describe, expect, it } from "vitest";
import { buildCalendar, escapeText, foldLine } from "./ical";

describe("iCal", () => {
  it("buduje kalendarz z wydarzeniem w UTC i końcówkami CRLF", () => {
    const ics = buildCalendar({
      name: "Korki — lekcje",
      now: new Date("2026-09-28T12:00:00Z"),
      events: [
        {
          uid: "lesson-1@korki",
          start: new Date("2026-10-05T14:00:00Z"),
          end: new Date("2026-10-05T15:00:00Z"),
          summary: "Matematyka: Kasia",
          location: "Online",
        },
      ],
    });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261005T140000Z\r\n");
    expect(ics).toContain("DTEND:20261005T150000Z\r\n");
    expect(ics).toContain("DTSTAMP:20260928T120000Z\r\n");
    expect(ics).toContain("STATUS:CONFIRMED");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/\n/);
  });

  it("escapuje znaki specjalne", () => {
    expect(escapeText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });

  it("łamie długie linie na 75 bajtów bez rozcinania polskich znaków", () => {
    const line = `DESCRIPTION:${"żółć ".repeat(30)}`;
    const folded = foldLine(line);
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(parts.slice(1).every((p) => p.startsWith(" "))).toBe(true);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
  });
});
