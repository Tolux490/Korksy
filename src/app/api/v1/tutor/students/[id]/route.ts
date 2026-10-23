import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import type { TutorStudentDetail } from "@/lib/api-types";
import { lessonStatus } from "@/lib/lesson-status";
import { levelLabel } from "@/lib/levels";
import { toWarsaw } from "@/lib/warsaw-time";

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** GET /api/v1/tutor/students/<id> — karta ucznia: cele, uwagi rodzica, historia lekcji z notatkami. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/tutor/students/[id]">) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const id = (await ctx.params).id;
  if (!z.uuid().safeParse(id).success) return apiError(404, "not_found", "Nie znaleziono ucznia.");
  const [{ data: pair }, { data: student }, { data: lessons }] = await Promise.all([
    auth.supabase.from("tutor_students").select("source").eq("tutor_id", auth.user.id).eq("student_id", id).maybeSingle(),
    auth.supabase.from("students").select("first_name, level, goals, notes").eq("id", id).maybeSingle(),
    auth.supabase
      .from("lessons")
      .select("id, starts_at, status, booking:bookings!lessons_booking_id_fkey(offering:tutor_offerings(subject:subjects(name))), note:lesson_notes(topic, homework, progress), private:lesson_private_notes(body)")
      .eq("tutor_id", auth.user.id)
      .eq("student_id", id)
      .not("status", "in", "(held,expired)")
      .order("starts_at", { ascending: false })
      .limit(100),
  ]);
  if (!pair || !student) return apiError(404, "not_found", "Nie znaleziono ucznia.");

  return apiJson<TutorStudentDetail>({
    id,
    firstName: student.first_name,
    level: levelLabel(student.level),
    goals: student.goals,
    notes: student.notes,
    source: pair.source,
    lessons: (lessons ?? []).map((l) => {
      const status = lessonStatus(l.status);
      const note = one(l.note);
      return {
        id: l.id,
        date: toWarsaw(new Date(l.starts_at)).date,
        start: toWarsaw(new Date(l.starts_at)).time,
        subject: l.booking?.offering?.subject?.name ?? "Lekcja",
        statusLabel: status.label,
        statusTone: status.tone,
        note: note ? { topic: note.topic, homework: note.homework, progress: note.progress } : null,
        privateNote: one(l.private)?.body ?? null,
      };
    }),
  });
}
