/**
 * Wolne terminy korepetytora (SPEC.md "Algorytm wolnych slotów").
 *
 * 1. Rozwiń tygodniowy grafik na konkretne daty (czas polski), nałóż wyjątki.
 * 2. Podziel na sloty wg kroku; slot = wybrana długość lekcji.
 * 3. Usuń sloty nachodzące na lekcje held/scheduled/confirmed (z buforem przed i po).
 * 4. Usuń sloty wcześniejsze niż teraz + minimalne wyprzedzenie i dalsze niż horyzont.
 * 5. Zwróć starty w UTC; ekran pokazuje je w czasie polskim.
 *
 * Czysta funkcja: dane wejściowe daje public.slot_inputs (bez danych uczniów).
 */
import { addDays, hhmmToMinutes, isoWeekday, toWarsaw, warsawToUtc } from "@/lib/warsaw-time";

export interface SlotSettings {
  buffer_min: number;
  min_notice_h: number;
  max_horizon_days: number;
  slot_step_min: number;
}

export interface RuleInput {
  weekday: number;
  start: string; // "HH:MM"
  end: string;
}

export interface ExceptionInput {
  date: string; // YYYY-MM-DD
  type: "blocked" | "extra";
  start: string | null; // null + blocked = cały dzień
  end: string | null;
}

export interface BusyInput {
  start: string; // ISO UTC
  end: string;
}

export interface SlotInputs {
  settings: SlotSettings;
  rules: RuleInput[];
  exceptions: ExceptionInput[];
  busy: BusyInput[];
}

export interface DaySlots {
  date: string;
  slots: string[]; // ISO UTC
}

type Range = [number, number]; // minuty od północy, [start, koniec)

function merge(ranges: Range[]): Range[] {
  const sorted = ranges.filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const [s, e] of sorted) {
    const last = out.at(-1);
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

function subtract(ranges: Range[], cut: Range): Range[] {
  return ranges.flatMap(([s, e]): Range[] => {
    if (cut[1] <= s || cut[0] >= e) return [[s, e]];
    return [
      [s, Math.max(s, cut[0])],
      [Math.min(e, cut[1]), e],
    ].filter(([a, b]) => b > a) as Range[];
  });
}

/** Godziny dostępności w danym dniu po uwzględnieniu wyjątków (minuty od północy, czas polski). */
export function dayRanges(date: string, rules: RuleInput[], exceptions: ExceptionInput[]): Range[] {
  const weekday = isoWeekday(date);
  const todays = exceptions.filter((x) => x.date === date);
  if (todays.some((x) => x.type === "blocked" && !x.start)) return [];

  let ranges = merge([
    ...rules.filter((r) => r.weekday === weekday).map((r): Range => [hhmmToMinutes(r.start), hhmmToMinutes(r.end)]),
    ...todays
      .filter((x) => x.type === "extra" && x.start && x.end)
      .map((x): Range => [hhmmToMinutes(x.start!), hhmmToMinutes(x.end!)]),
  ]);
  for (const x of todays) {
    if (x.type === "blocked" && x.start && x.end) ranges = subtract(ranges, [hhmmToMinutes(x.start), hhmmToMinutes(x.end)]);
  }
  return ranges;
}

export function generateSlots(
  inputs: SlotInputs,
  opts: { durationMin: number; fromDate: string; toDate: string; now: Date },
): DaySlots[] {
  const { settings, rules, exceptions } = inputs;
  const step = settings.slot_step_min;
  const bufferMs = settings.buffer_min * 60_000;
  const earliest = opts.now.getTime() + settings.min_notice_h * 3_600_000;
  const latest = opts.now.getTime() + settings.max_horizon_days * 86_400_000;
  const busy = inputs.busy.map((b) => [Date.parse(b.start), Date.parse(b.end)] as const);
  const durationMs = opts.durationMin * 60_000;

  const days: DaySlots[] = [];
  for (let date = opts.fromDate; date <= opts.toDate; date = addDays(date, 1)) {
    const slots: string[] = [];
    for (const [rangeStart, rangeEnd] of dayRanges(date, rules, exceptions)) {
      for (let m = rangeStart; m + opts.durationMin <= rangeEnd; m += step) {
        const start = warsawToUtc(date, m);
        if (!start) continue; // godzina nie istnieje (zmiana czasu)
        const s = start.getTime();
        const e = s + durationMs;
        if (s < earliest || s > latest) continue;
        if (busy.some(([bs, be]) => s < be + bufferMs && e + bufferMs > bs)) continue;
        slots.push(start.toISOString());
      }
    }
    days.push({ date, slots: [...new Set(slots)].sort() });
  }
  return days;
}

/** Najbliższy wolny termin (do karty w wyszukiwarce) albo null. */
export function nextAvailableSlot(
  inputs: SlotInputs,
  opts: { durationMin: number; fromDate: string; days: number; now: Date },
): string | null {
  const days = generateSlots(inputs, { ...opts, toDate: addDays(opts.fromDate, opts.days - 1) });
  return days.find((d) => d.slots.length > 0)?.slots[0] ?? null;
}

/** Pierwszy wolny start danego dnia, a przy podanej godzinie: start w tej godzinie (np. 16 → 16:00–16:59, czas polski). */
export function slotAt(day: DaySlots | undefined, hour?: number): string | null {
  const slots = day?.slots ?? [];
  if (hour === undefined) return slots[0] ?? null;
  return slots.find((iso) => Math.floor(toWarsaw(new Date(iso)).minutes / 60) === hour) ?? null;
}
