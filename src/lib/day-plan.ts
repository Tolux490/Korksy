import type { SupabaseClient } from "@supabase/supabase-js";
import type { DayPlan, DayPlanLesson, Range } from "@/lib/api-types";
import type { Database } from "@/lib/database.types";
import { lessonStatus } from "@/lib/lesson-status";
import { levelLabel } from "@/lib/levels";
import { dayRanges, type ExceptionInput } from "@/lib/slots";
import { addDays, hhmmToMinutes, mondayOf, toWarsaw, warsawToUtc } from "@/lib/warsaw-time";

/**
 * Plan dnia korepetytora: oś godzin (dostępność, blokady, zajętości z kalendarza, lekcje)
 * i szczegóły lekcji z tym, co przerobić. Wspólne dla strony (/tutor/kalendarz/dzien)
 * i aplikacji mobilnej (GET /api/v1/tutor/day/<data>). Czytamy klientem z RLS korepetytora.
 */

export type { DayPlan, DayPlanLesson, Range } from "@/lib/api-types";

/** Lekcje, które zajmują miejsce w planie dnia (odwołane i nieopłacone pokazujemy osobno). */
export const DAY_ACTIVE_STATUSES = ["held", "scheduled", "confirmed", "completed", "paid_out", "disputed"] as const;
const isActive = (status: string) => (DAY_ACTIVE_STATUSES as readonly string[]).includes(status);
const SOLID = ["confirmed", "completed", "paid_out"];
const JOIN_BEFORE_MS = 10 * 60_000;

/** Zakres osi: godzina przed pierwszym wydarzeniem do godziny po ostatnim, min. 6 godzin; pusty dzień 8–20. */
export function axisRange(marks: number[]): { firstHour: number; lastHour: number } {
  let firstHour = marks.length ? Math.max(0, Math.floor(Math.min(...marks) / 60) - 1) : 8;
  let lastHour = marks.length ? Math.min(24, Math.ceil(Math.max(...marks) / 60) + 1) : 20;
  if (lastHour - firstHour < 6) {
    lastHour = Math.min(24, firstHour + 6);
    firstHour = Math.max(0, lastHour - 6);
  }
  return { firstHour, lastHour };
}

type Note = { topic: string | null; homework: string | null; to_improve: string | null } | null;

/** Co przerobić: wiadomość przy rezerwacji, cele, ostatnia notatka z tym uczniem, uwagi rodzica. */
export function prepNotes(input: {
  bookingNotes: string | null;
  goals: string | null;
  studentNotes: string | null;
  lastNote: Note;
  privateNote: string | null;
}): { label: string; text: string }[] {
  const items: [string, string | null | undefined][] = [
    ["Wiadomość przy rezerwacji", input.bookingNotes],
    ["Cele ucznia", input.goals],
    ["Praca domowa z ostatniej lekcji", input.lastNote?.homework],
    ["Do poprawy", input.lastNote?.to_improve],
    ["Ostatni temat", input.lastNote?.topic],
    ["Twoja prywatna notatka", input.privateNote],
    ["Uwagi rodzica", input.studentNotes],
  ];
  return items.filter((item): item is [string, string] => !!item[1]?.trim()).map(([label, text]) => ({ label, text }));
}

const one = <T>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? (value[0] ?? null) : (value ?? null));

const LESSON_FIELDS =
  "id, student_id, starts_at, ends_at, status, mode, address, meeting_url, student:students(first_name, level, goals, notes), booking:bookings!lessons_booking_id_fkey(notes, offering:tutor_offerings(subject:subjects(name)))";

export async function getDayPlan(supabase: SupabaseClient<Database>, tutorId: string, date: string, now: number): Promise<DayPlan> {
  const today = toWarsaw(new Date(now)).date;
  const dayStart = warsawToUtc(date, 0)!;
  const dayEnd = warsawToUtc(addDays(date, 1), 0)!;
  const weekStart = mondayOf(date);

  const [{ data: rules }, { data: exceptions }, { data: lessons }, { data: busy }, { data: tutor }, { data: weekLessons }] = await Promise.all([
    supabase.from("availability_rules").select("weekday, start_time, end_time").eq("tutor_id", tutorId),
    supabase.from("availability_exceptions").select("date, type, start_time, end_time").eq("tutor_id", tutorId).eq("date", date),
    supabase
      .from("lessons")
      .select(LESSON_FIELDS)
      .eq("tutor_id", tutorId)
      .gte("starts_at", dayStart.toISOString())
      .lt("starts_at", dayEnd.toISOString())
      .order("starts_at"),
    supabase
      .from("external_busy")
      .select("starts_at, ends_at")
      .eq("tutor_id", tutorId)
      .lt("starts_at", dayEnd.toISOString())
      .gt("ends_at", dayStart.toISOString()),
    supabase.from("tutors").select("address").eq("id", tutorId).single(),
    supabase
      .from("lessons")
      .select("starts_at")
      .eq("tutor_id", tutorId)
      .in("status", DAY_ACTIVE_STATUSES)
      .gte("starts_at", warsawToUtc(weekStart, 0)!.toISOString())
      .lt("starts_at", warsawToUtc(addDays(weekStart, 7), 0)!.toISOString()),
  ]);

  const active = (lessons ?? []).filter((l) => isActive(l.status));

  // ostatnia notatka z każdym uczniem tego dnia
  const studentIds = [...new Set(active.map((l) => l.student_id))];
  const { data: previous } = studentIds.length
    ? await supabase
        .from("lessons")
        .select("student_id, note:lesson_notes(topic, homework, to_improve), private:lesson_private_notes(body)")
        .eq("tutor_id", tutorId)
        .in("student_id", studentIds)
        .in("status", ["completed", "paid_out"])
        .lt("starts_at", dayStart.toISOString())
        .order("starts_at", { ascending: false })
        .limit(60)
    : { data: [] };
  const lastNotes = new Map<string, { note: Note; privateNote: string | null }>();
  for (const p of previous ?? []) {
    const note = one(p.note) as Note;
    const privateNote = one(p.private)?.body ?? null;
    if (!lastNotes.has(p.student_id) && (note || privateNote)) lastNotes.set(p.student_id, { note, privateNote });
  }

  const exceptionInputs: ExceptionInput[] = (exceptions ?? []).map((e) => ({
    date: e.date,
    type: e.type,
    start: e.start_time?.slice(0, 5) ?? null,
    end: e.end_time?.slice(0, 5) ?? null,
  }));
  const ruleInputs = (rules ?? []).map((r) => ({ weekday: r.weekday, start: r.start_time.slice(0, 5), end: r.end_time.slice(0, 5) }));
  const available = dayRanges(date, ruleInputs, exceptionInputs) as Range[];
  const isVacation = exceptionInputs.some((e) => e.type === "blocked" && !e.start);
  const blocked: Range[] = exceptionInputs
    .filter((e) => e.type === "blocked" && e.start && e.end)
    .map((e) => [hhmmToMinutes(e.start!), hhmmToMinutes(e.end!)]);
  const minuteOf = (iso: string, end = false) => {
    const t = Date.parse(iso);
    if (t <= dayStart.getTime()) return 0;
    if (t >= dayEnd.getTime()) return end ? 1440 : 0;
    return toWarsaw(new Date(t)).minutes;
  };
  const busyRanges: Range[] = (busy ?? []).map((b): Range => [minuteOf(b.starts_at), minuteOf(b.ends_at, true)]).filter(([s, e]) => e > s);

  const planLessons: DayPlanLesson[] = active.map((l) => {
    const status = lessonStatus(l.status);
    const startMin = minuteOf(l.starts_at);
    const endMin = minuteOf(l.ends_at, true);
    const starts = Date.parse(l.starts_at);
    const ends = Date.parse(l.ends_at);
    const place = l.mode === "at_tutor" ? (l.address ?? tutor?.address ?? null) : l.mode === "at_student" ? l.address : null;
    const canJoin = l.status === "confirmed" && !!l.meeting_url && now >= starts - JOIN_BEFORE_MS && now <= ends;
    const last = lastNotes.get(l.student_id);
    return {
      id: l.id,
      studentId: l.student_id,
      studentName: l.student?.first_name ?? "uczeń",
      level: l.student?.level ? levelLabel(l.student.level) : null,
      subject: l.booking?.offering?.subject?.name ?? "Lekcja",
      status: l.status,
      statusLabel: status.label,
      statusTone: status.tone,
      solid: SOLID.includes(l.status),
      startsAt: l.starts_at,
      endsAt: l.ends_at,
      start: toWarsaw(new Date(starts)).time,
      end: toWarsaw(new Date(ends)).time,
      startMin,
      endMin,
      mode: l.mode,
      place,
      mapsUrl: place && l.mode === "at_student" ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null,
      meetingUrl: canJoin ? l.meeting_url : null,
      joinOpensLater: l.mode === "online" && now < starts - JOIN_BEFORE_MS,
      prep: prepNotes({
        bookingNotes: l.booking?.notes ?? null,
        goals: l.student?.goals ?? null,
        studentNotes: l.student?.notes ?? null,
        lastNote: last?.note ?? null,
        privateNote: last?.privateNote ?? null,
      }),
    };
  });

  const marks = [...available.flat(), ...blocked.flat(), ...busyRanges.flat(), ...planLessons.flatMap((l) => [l.startMin, l.endMin])];
  const lessonDays = new Set((weekLessons ?? []).map((l) => toWarsaw(new Date(l.starts_at)).date));

  return {
    date,
    today,
    isVacation,
    available,
    blocked,
    busy: busyRanges,
    lessons: planLessons,
    other: (lessons ?? [])
      .filter((l) => !isActive(l.status))
      .map((l) => ({
        id: l.id,
        start: toWarsaw(new Date(l.starts_at)).time,
        studentName: l.student?.first_name ?? "uczeń",
        statusLabel: lessonStatus(l.status).label,
      })),
    ...axisRange(marks),
    nowMinutes: date === today ? toWarsaw(new Date(now)).minutes : null,
    week: Array.from({ length: 7 }, (_, i) => {
      const d = addDays(weekStart, i);
      return { date: d, hasLessons: lessonDays.has(d) };
    }),
  };
}

export const isPlanDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && warsawToUtc(value, 0) !== null;
