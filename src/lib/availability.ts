import "server-only";
import { type DaySlots, generateSlots, nextAvailableSlot, slotAt, type SlotInputs } from "@/lib/slots";
import { createClient } from "@/lib/supabase/server";
import { addDays, toWarsaw, warsawToUtc } from "@/lib/warsaw-time";

export const LESSON_DURATIONS = [45, 60, 90] as const;
export type LessonDuration = (typeof LESSON_DURATIONS)[number];

/** Dzisiejsza data w Polsce (nie w UTC — o 00:30 czasu polskiego w UTC jest jeszcze wczoraj). */
export function todayInWarsaw(now = new Date()): string {
  return toWarsaw(now).date;
}

async function slotInputs(tutorId: string, fromDate: string, toDate: string): Promise<SlotInputs | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("slot_inputs", {
    p_tutor_id: tutorId,
    p_from: warsawToUtc(fromDate, 0)!.toISOString(),
    p_to: warsawToUtc(addDays(toDate, 1), 0)!.toISOString(),
  });
  if (error) throw new Error(`slot_inputs: ${error.message}`);
  return (data as SlotInputs | null) ?? null;
}

/** Wolne terminy korepetytora na kolejne dni (czas polski), starty w UTC. */
export async function getAvailableSlots(
  tutorId: string,
  opts: { durationMin: LessonDuration; fromDate: string; days: number; now?: Date },
): Promise<DaySlots[] | null> {
  const toDate = addDays(opts.fromDate, opts.days - 1);
  const inputs = await slotInputs(tutorId, opts.fromDate, toDate);
  if (!inputs) return null;
  return generateSlots(inputs, { durationMin: opts.durationMin, fromDate: opts.fromDate, toDate, now: opts.now ?? new Date() });
}

/** Najbliższy wolny termin 60 min w ciągu 2 tygodni — dla kart w wynikach wyszukiwania. */
export async function getNextSlots(tutorIds: string[], now = new Date()): Promise<Map<string, string | null>> {
  const fromDate = todayInWarsaw(now);
  const entries = await Promise.all(
    tutorIds.map(async (id): Promise<[string, string | null]> => {
      const inputs = await slotInputs(id, fromDate, addDays(fromDate, 13)).catch(() => null);
      return [id, inputs ? nextAvailableSlot(inputs, { durationMin: 60, fromDate, days: 14, now }) : null];
    }),
  );
  return new Map(entries);
}

/** Wolny termin 60 min danego dnia (przy podanej godzinie: start w tej godzinie) — filtr "Kiedy?" w wyszukiwarce. */
export async function getSlotsAt(tutorIds: string[], date: string, hour: number | undefined, now = new Date()): Promise<Map<string, string | null>> {
  const entries = await Promise.all(
    tutorIds.map(async (id): Promise<[string, string | null]> => {
      const inputs = await slotInputs(id, date, date).catch(() => null);
      if (!inputs) return [id, null];
      const [day] = generateSlots(inputs, { durationMin: 60, fromDate: date, toDate: date, now });
      return [id, slotAt(day, hour)];
    }),
  );
  return new Map(entries);
}
