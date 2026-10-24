import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LessonMode, StandingItem } from "@/lib/api-types";
import type { CurrentUser } from "@/lib/auth";
import { getAvailableSlots } from "@/lib/availability";
import { startBooking, type StartBookingResult } from "@/lib/booking/start";
import type { Database } from "@/lib/database.types";
import { lessonStatus } from "@/lib/lesson-status";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays, toWarsaw, warsawToUtc } from "@/lib/warsaw-time";

/**
 * Stały termin (supabase/migrations/20260928002500_standing_slots.sql): korepetytor proponuje, rodzic potwierdza
 * i płaci pierwszą lekcję (seria co tydzień, płatność co tydzień), kolejne tygodnie dokłada baza.
 * Odczyt klientem użytkownika (RLS: tylko strony stałego terminu), zmiany funkcjami SQL przez serwer.
 */

type Db = SupabaseClient<Database>;
type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const DB_ERRORS: Record<string, string> = {
  student_not_linked: "Stały termin możesz zaproponować uczniowi, z którym już masz lekcje.",
  duration_not_offered: "Nie prowadzisz lekcji o tej długości z tego przedmiotu.",
  mode_not_offered: "Ta forma zajęć nie jest w Twojej ofercie dla tego przedmiotu.",
  standing_duplicate: "Ten uczeń ma już stały termin o tej godzinie.",
  start_in_past: "Wybierz datę od jutra.",
  address_required: "Podaj adres lekcji u ucznia.",
  standing_not_available: "Ten stały termin nie jest już dostępny.",
  lesson_not_skippable: "Tej lekcji nie da się pominąć (jest już opłacona albo minęła). Odwołaj ją na stronie lekcji.",
  tutor_not_bookable: "Profil korepetytora nie jest teraz widoczny.",
};
const dbError = (message: string, fallback: string) => Object.entries(DB_ERRORS).find(([code]) => message.includes(code))?.[1] ?? fallback;

const PAY_DEADLINE_H = 24;

/** Pierwsza data o danym dniu tygodnia (1 = pon.) od dnia `from` włącznie. */
export function nextWeekday(from: string, weekday: number): string {
  const dow = ((new Date(`${from}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
  return addDays(from, (weekday - dow + 7) % 7);
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Stałe terminy użytkownika (korepetytora albo rodzica) z najbliższymi lekcjami. */
export async function listStanding(supabase: Db, user: { id: string; role: string }): Promise<StandingItem[]> {
  const { data: slots } = await supabase
    .from("standing_slots")
    .select(
      "id, tutor_id, payer_id, weekday, start_time, duration_min, mode, address, note, first_date, status, auto_charge, booking_id, offering:tutor_offerings(price_45, price_60, price_90, subject:subjects(name)), student:students(first_name)",
    )
    .neq("status", "ended")
    .order("created_at", { ascending: false });
  if (!slots?.length) return [];

  // aktywne: dociągnij kolejne tygodnie / cofnij do propozycji, gdy pierwsza płatność przepadła
  const admin = createAdminClient();
  await Promise.all(slots.filter((s) => s.status === "active").map((s) => admin.rpc("extend_standing_slot", { p_slot_id: s.id })));

  const ids = slots.map((s) => s.id);
  const [{ data: fresh }, { data: tutors }] = await Promise.all([
    supabase.from("standing_slots").select("id, status, booking_id").in("id", ids),
    supabase.from("public_tutors").select("id, display_name, slug").in("id", [...new Set(slots.map((s) => s.tutor_id))]),
  ]);
  const state = new Map((fresh ?? []).map((s) => [s.id, s]));
  const bookingIds = (fresh ?? []).map((s) => s.booking_id).filter((id): id is string => !!id);
  const [{ data: bookings }, { data: lessons }] = await Promise.all([
    bookingIds.length ? supabase.from("bookings").select("id, status").in("id", bookingIds) : Promise.resolve({ data: [] }),
    bookingIds.length
      ? supabase
          .from("lessons")
          .select("id, booking_id, starts_at, status")
          .in("booking_id", bookingIds)
          .gte("ends_at", new Date().toISOString())
          .in("status", ["held", "scheduled", "confirmed"])
          .order("starts_at")
      : Promise.resolve({ data: [] }),
  ]);
  const bookingStatus = new Map((bookings ?? []).map((b) => [b.id, b.status]));
  const tutorById = new Map((tutors ?? []).map((t) => [t.id, t]));

  return slots.flatMap((s): StandingItem[] => {
    const now = state.get(s.id);
    if (!now || now.status === "ended") return [];
    const price = s.duration_min === 45 ? s.offering?.price_45 : s.duration_min === 90 ? s.offering?.price_90 : s.offering?.price_60;
    const upcoming = (lessons ?? [])
      .filter((l) => l.booking_id === now.booking_id)
      .slice(0, 5)
      .map((l) => {
        const local = toWarsaw(new Date(l.starts_at));
        const paid = l.status === "confirmed";
        return {
          lessonId: l.id,
          date: local.date,
          start: local.time,
          paid,
          statusLabel: paid ? "opłacona" : lessonStatus(l.status).label,
          payBy: paid ? null : new Date(Date.parse(l.starts_at) - PAY_DEADLINE_H * 3_600_000).toISOString(),
        };
      });
    const tutor = tutorById.get(s.tutor_id);
    return [
      {
        id: s.id,
        role: user.id === s.tutor_id ? "tutor" : "payer",
        status: now.status as "proposed" | "active",
        awaitingPayment: now.status === "active" && bookingStatus.get(now.booking_id ?? "") === "pending",
        weekday: s.weekday,
        start: s.start_time.slice(0, 5),
        duration: s.duration_min,
        mode: s.mode as LessonMode,
        subject: s.offering?.subject?.name ?? "Lekcja",
        price: price ?? null,
        tutorName: tutor?.display_name ?? "Korepetytor",
        tutorSlug: tutor?.slug ?? null,
        studentName: s.student?.first_name ?? "uczeń",
        address: s.address,
        note: s.note,
        firstDate: s.first_date,
        autoCharge: s.auto_charge,
        upcoming,
      },
    ];
  });
}

export interface ProposeInput {
  studentId: string;
  offeringId: string;
  weekday: number;
  start: string; // HH:MM
  duration: 45 | 60 | 90;
  mode: LessonMode;
  address?: string;
  firstDate: string; // RRRR-MM-DD
  note?: string;
}

/** Korepetytor proponuje; pierwsza lekcja musi mieścić się w jego godzinach pracy i być wolna. */
export async function proposeStanding(tutorId: string, input: ProposeInput): Promise<Result<string>> {
  const firstDate = nextWeekday(input.firstDate, input.weekday);
  const start = warsawToUtc(firstDate, minutesOf(input.start));
  if (!start) return { ok: false, error: "Ta godzina nie istnieje tego dnia (zmiana czasu). Wybierz inną." };
  const slots = await getAvailableSlots(tutorId, { durationMin: input.duration, fromDate: firstDate, days: 1 });
  if (!(slots ?? []).some((d) => d.slots.includes(start.toISOString()))) {
    return { ok: false, error: "Pierwsza lekcja nie mieści się w Twoich godzinach pracy albo ten termin jest zajęty. Zmień datę lub godzinę." };
  }
  const { data, error } = await createAdminClient().rpc("propose_standing_slot", {
    p_tutor_id: tutorId,
    p_student_id: input.studentId,
    p_offering_id: input.offeringId,
    p_weekday: input.weekday,
    p_start_time: input.start,
    p_duration_min: input.duration,
    p_mode: input.mode,
    p_address: input.address ?? "",
    p_first_date: firstDate,
    p_note: input.note ?? "",
  });
  if (error || !data) return { ok: false, error: dbError(error?.message ?? "", "Nie udało się zapisać propozycji.") };
  return { ok: true, value: data as string };
}

/**
 * Rodzic potwierdza: rezerwacja serii co tydzień (4 tygodnie, płatność co tydzień) od najbliższego terminu,
 * zapłata za pierwszą lekcję teraz; autoCharge = karta zapisana do kolejnych pobrań, inaczej płaci sam do 24 h przed.
 */
export async function acceptStanding(user: CurrentUser, slotId: string, autoCharge: boolean, appReturnUrl?: string): Promise<StartBookingResult> {
  const admin = createAdminClient();
  const { data: slot } = await admin
    .from("standing_slots")
    .select("id, payer_id, status, offering_id, student_id, weekday, start_time, duration_min, mode, address, note, first_date, tutor:tutors(slug)")
    .eq("id", slotId)
    .maybeSingle();
  if (!slot || slot.payer_id !== user.id || slot.status !== "proposed" || !slot.tutor?.slug) {
    return { ok: false, error: "Ten stały termin nie jest już dostępny." };
  }
  const tomorrow = addDays(toWarsaw(new Date()).date, 1);
  const date = nextWeekday(slot.first_date > tomorrow ? slot.first_date : tomorrow, slot.weekday);
  const start = warsawToUtc(date, minutesOf(slot.start_time));
  if (!start) return { ok: false, error: "Nie udało się ustalić terminu pierwszej lekcji." };

  const result = await startBooking(user, {
    tutorSlug: slot.tutor.slug,
    offeringId: slot.offering_id,
    studentId: slot.student_id,
    start: start.toISOString(),
    duration: slot.duration_min as 45 | 60 | 90,
    mode: slot.mode,
    kind: "series",
    weeks: 4,
    seriesPayment: "weekly",
    autoCharge,
    address: slot.address ?? undefined,
    notes: slot.note ? `Stały termin: ${slot.note}` : "Stały termin",
    appReturnUrl,
  });
  if (!result.ok || !result.bookingId) return result.ok ? { ok: false, error: "Nie udało się zarezerwować." } : result;
  const { error } = await admin.rpc("attach_standing_booking", {
    p_slot_id: slotId,
    p_payer_id: user.id,
    p_booking_id: result.bookingId,
    p_auto_charge: autoCharge,
  });
  if (error) return { ok: false, error: dbError(error.message, "Nie udało się zapisać stałego terminu.") };
  return result;
}

export async function updateStanding(actorId: string, slotId: string, weekday: number, start: string, from: string): Promise<Result<null>> {
  const { error } = await createAdminClient().rpc("update_standing_slot", {
    p_slot_id: slotId,
    p_actor: actorId,
    p_weekday: weekday,
    p_start_time: start,
    p_from: from,
  });
  return error ? { ok: false, error: dbError(error.message, "Nie udało się zmienić terminu.") } : { ok: true, value: null };
}

export async function skipStandingLesson(actorId: string, lessonId: string): Promise<Result<null>> {
  const { error } = await createAdminClient().rpc("skip_standing_lesson", { p_lesson_id: lessonId, p_actor: actorId });
  return error ? { ok: false, error: dbError(error.message, "Nie udało się pominąć lekcji.") } : { ok: true, value: null };
}

export async function endStanding(actorId: string, slotId: string): Promise<Result<null>> {
  const { error } = await createAdminClient().rpc("end_standing_slot", { p_slot_id: slotId, p_actor: actorId });
  return error ? { ok: false, error: dbError(error.message, "Nie udało się zakończyć.") } : { ok: true, value: null };
}
