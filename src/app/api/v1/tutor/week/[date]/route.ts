import type { NextRequest } from "next/server";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import type { LessonMode, WeekData } from "@/lib/api-types";
import { isPlanDate } from "@/lib/day-plan";
import { lessonStatus } from "@/lib/lesson-status";
import { addDays, mondayOf, toWarsaw, warsawToUtc } from "@/lib/warsaw-time";

/** GET /api/v1/tutor/week/<data> — lekcje tygodnia (pon–nd) zawierającego tę datę, jak tydzień w /tutor/kalendarz. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/tutor/week/[date]">) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const { date } = await ctx.params;
  if (!isPlanDate(date)) return apiError(400, "invalid_date", "Niepoprawna data.");
  const weekStart = mondayOf(date);
  const { data: lessons } = await auth.supabase
    .from("lessons")
    .select("id, starts_at, ends_at, status, mode, student:students(first_name), booking:bookings!lessons_booking_id_fkey(offering:tutor_offerings(subject:subjects(name)))")
    .eq("tutor_id", auth.user.id)
    .not("status", "in", "(held,expired)")
    .gte("starts_at", warsawToUtc(weekStart, 0)!.toISOString())
    .lt("starts_at", warsawToUtc(addDays(weekStart, 7), 0)!.toISOString())
    .order("starts_at");

  return apiJson<WeekData>({
    days: Array.from({ length: 7 }, (_, i) => {
      const d = addDays(weekStart, i);
      return {
        date: d,
        lessons: (lessons ?? [])
          .filter((l) => toWarsaw(new Date(l.starts_at)).date === d)
          .map((l) => {
            const status = lessonStatus(l.status);
            return {
              id: l.id,
              start: toWarsaw(new Date(l.starts_at)).time,
              end: toWarsaw(new Date(l.ends_at)).time,
              studentName: l.student?.first_name ?? "uczeń",
              subject: l.booking?.offering?.subject?.name ?? "Lekcja",
              statusLabel: status.label,
              statusTone: status.tone,
              mode: l.mode as LessonMode,
            };
          }),
      };
    }),
  });
}
