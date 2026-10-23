/**
 * Przeliczenia między czasem polskim (grafik, ekran) a UTC (baza).
 * Bez bibliotek: przesunięcie strefy bierzemy z Intl, więc zmiana czasu
 * (ostatnia niedziela marca i października) jest obsłużona.
 */
import { APP_TIME_ZONE } from "@/lib/time";

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: APP_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

interface WarsawParts {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  minutes: number; // minuty od północy
}

export function toWarsaw(instant: Date): WarsawParts {
  const p = Object.fromEntries(partsFormatter.formatToParts(instant).map((x) => [x.type, x.value]));
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
  };
}

/** Przesunięcie czasu polskiego względem UTC w minutach (60 zimą, 120 latem). */
function offsetMinutes(instant: Date): number {
  const p = Object.fromEntries(partsFormatter.formatToParts(instant).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000);
}

/**
 * "2026-10-25" + 16:30 (minuty od północy) w czasie polskim → chwila UTC.
 * Zwraca null dla godziny, która tego dnia nie istnieje (przestawienie zegarów
 * wiosną 02:00→03:00). Godzina podwójna jesienią dostaje pierwsze wystąpienie.
 */
export function warsawToUtc(date: string, minutes: number): Date | null {
  const [y, m, d] = date.split("-").map(Number);
  const naive = Date.UTC(y, m - 1, d, 0, minutes);
  // przesunięcia dobę przed i po obejmują oba możliwe (zimowe i letnie)
  const offsets = [offsetMinutes(new Date(naive - 86_400_000)), offsetMinutes(new Date(naive + 86_400_000))];
  const candidates = [...new Set(offsets)].map((o) => naive - o * 60_000).sort((a, b) => a - b);
  for (const utc of candidates) {
    const back = toWarsaw(new Date(utc));
    if (back.date === date && back.minutes === minutes) return new Date(utc);
  }
  return null;
}

/** Kolejne daty kalendarzowe: "2026-10-31" + 1 = "2026-11-01". */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Dzień tygodnia ISO: 1 = poniedziałek … 7 = niedziela. */
export function isoWeekday(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
}

/** Poniedziałek tygodnia, w którym leży data. */
export function mondayOf(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

/** "16:30" → 990 */
export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** 990 → "16:30"; 1440 → "24:00" */
export function minutesToHhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
