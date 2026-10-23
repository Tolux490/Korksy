import ical, { type EventInstance, type VEvent } from "node-ical";
import { addDays, warsawToUtc } from "@/lib/warsaw-time";

/**
 * Zajętości z pliku iCal (Google, Apple, Outlook): tylko przedziały czasu, bez tytułów i opisów.
 * Pomijamy wydarzenia „wolne” (TRANSP:TRANSPARENT — np. całodniowe urodziny w Google) i odwołane.
 * Wydarzenie całodniowe blokuje całe dni w czasie polskim.
 */
export interface BusyInterval {
  s: string; // ISO UTC
  e: string;
}

const MAX_INSTANCES = 3000;

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function parseBusy(icsText: string, from: Date, to: Date): BusyInterval[] {
  const data = ical.sync.parseICS(icsText);
  const out: BusyInterval[] = [];
  for (const item of Object.values(data)) {
    if (!item || item.type !== "VEVENT") continue;
    const event = item as VEvent;
    if (String(event.transparency ?? "").toUpperCase() === "TRANSPARENT") continue;
    if (String(event.status ?? "").toUpperCase() === "CANCELLED") continue;

    let instances: EventInstance[];
    try {
      instances = ical.expandRecurringEvent(event, { from, to, expandOngoing: true });
    } catch {
      continue; // uszkodzone wydarzenie nie zatrzymuje całej synchronizacji
    }
    for (const inst of instances) {
      const start = new Date(inst.start);
      const end = new Date(inst.end ?? inst.start);
      if (inst.isFullDay) {
        // data bez godziny: node-ical daje lokalną północ; liczymy całe dni w czasie polskim
        const firstDay = ymd(start);
        const lastDay = end > start ? ymd(new Date(end.getTime() - 1)) : firstDay;
        const s = warsawToUtc(firstDay, 0);
        const e = warsawToUtc(addDays(lastDay, 1), 0);
        if (s && e && e > s) out.push({ s: s.toISOString(), e: e.toISOString() });
      } else if (end > start) {
        out.push({ s: start.toISOString(), e: end.toISOString() });
      }
      if (out.length >= MAX_INSTANCES) return out;
    }
  }
  return out
    .filter((b) => Date.parse(b.e) > from.getTime() && Date.parse(b.s) < to.getTime())
    .sort((a, b) => a.s.localeCompare(b.s));
}

/** webcal:// (Apple) i https:// → https://; inne schematy odrzucamy. */
export function normalizeCalendarUrl(input: string): string | null {
  const trimmed = input.trim().replace(/^webcals?:\/\//i, "https://");
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}
