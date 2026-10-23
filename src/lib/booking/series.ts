import { addDays, toWarsaw, warsawToUtc } from "@/lib/warsaw-time";

export const SERIES_WEEKS = [4, 6, 8] as const;

/**
 * Terminy serii cotygodniowej: ta sama godzina czasu polskiego co tydzień
 * (przez zmianę czasu 17:00 zostaje 17:00, choć w UTC przesuwa się o godzinę).
 */
export function weeklyStarts(firstStartIso: string, weeks: number): string[] {
  const { date, minutes } = toWarsaw(new Date(firstStartIso));
  return Array.from({ length: weeks }, (_, i) => warsawToUtc(addDays(date, i * 7), minutes)?.toISOString()).filter(
    (s): s is string => !!s,
  );
}

/** Podział na wolne i zajęte tygodnie (zajęte pomijamy i pokazujemy przed płatnością). */
export function splitByAvailability(starts: string[], freeSlots: Set<string>): { available: string[]; skipped: string[] } {
  return {
    available: starts.filter((s) => freeSlots.has(s)),
    skipped: starts.filter((s) => !freeSlots.has(s)),
  };
}
