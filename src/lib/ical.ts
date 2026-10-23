import { BRAND_NAME } from "@/lib/brand";

/**
 * Minimalny generator iCalendar (RFC 5545) do eksportu lekcji do Google/Apple
 * Calendar. Czasy w UTC (sufiks Z), więc strefa czasowa nie wymaga VTIMEZONE.
 */

export interface CalendarEvent {
  uid: string;
  start: Date;
  end: Date;
  summary: string;
  description?: string;
  location?: string;
  url?: string;
  cancelled?: boolean;
}

/** 2026-10-05T14:00:00.000Z → 20261005T140000Z */
function icalDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Znaki specjalne w wartościach tekstowych: \ ; , i nowe linie. */
export function escapeText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Linie dłuższe niż 75 bajtów są łamane (CRLF + spacja), bez rozcinania znaków UTF-8. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // linie kontynuacji zaczynają się od spacji
    if (bytes + size > limit) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

export function buildCalendar(opts: { name: string; events: CalendarEvent[]; now?: Date }): string {
  const stamp = icalDate(opts.now ?? new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${BRAND_NAME}//Kalendarz lekcji//PL`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(opts.name)}`,
    "X-WR-TIMEZONE:Europe/Warsaw",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
  ];
  for (const e of opts.events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icalDate(e.start)}`,
      `DTEND:${icalDate(e.end)}`,
      `SUMMARY:${escapeText(e.summary)}`,
    );
    if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
    if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push(`STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

/** Link „dodaj do Google Calendar” dla jednego wydarzenia (bez pobierania pliku, działa też na telefonie). */
export function googleCalendarUrl(e: Pick<CalendarEvent, "start" | "end" | "summary" | "description" | "location">): string {
  const params = new URLSearchParams({ action: "TEMPLATE", text: e.summary, dates: `${icalDate(e.start)}/${icalDate(e.end)}`, ctz: "Europe/Warsaw" });
  if (e.description) params.set("details", e.description);
  if (e.location) params.set("location", e.location);
  return `https://calendar.google.com/calendar/render?${params}`;
}
