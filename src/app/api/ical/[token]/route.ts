import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { BRAND_NAME } from "@/lib/brand";
import { publicEnv } from "@/lib/env";
import { buildCalendar, type CalendarEvent } from "@/lib/ical";
import { createAdminClient } from "@/lib/supabase/admin";

const LESSON_FIELDS =
  "id, tutor_id, starts_at, ends_at, status, mode, address, meeting_url, student:students(first_name), booking:bookings!lessons_booking_id_fkey(offering:tutor_offerings(subject:subjects(name)))";

/**
 * GET /api/ical/<token>.ics — prywatny kalendarz lekcji do subskrypcji w Google/Apple Calendar.
 * Token korepetytora (tutors.ical_token): jego lekcje. Token płacącego albo ucznia (profiles.ical_token):
 * lekcje wszystkich jego dzieci / własne, w jednym kalendarzu.
 * Token jest sekretem jak hasło; można go wygenerować na nowo w aplikacji.
 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/ical/[token]">) {
  const { token } = await ctx.params;
  const parsed = z.uuid().safeParse(token.replace(/\.ics$/, ""));
  if (!parsed.success) return new NextResponse("Not found", { status: 404 });

  // Kalendarze subskrybowane przez Google nie mają sesji — token zastępuje logowanie,
  // więc czytamy przez service role, ale wyłącznie lekcje właściciela tokenu.
  const admin = createAdminClient();
  const now = Date.now();
  const fetchLessons = (by: { tutorId: string } | { studentIds: string[] }) => {
    const q = admin
      .from("lessons")
      .select(LESSON_FIELDS)
      .in("status", ["confirmed", "scheduled", "cancelled"])
      .gte("starts_at", new Date(now - 30 * 86_400_000).toISOString())
      .lte("starts_at", new Date(now + 180 * 86_400_000).toISOString())
      .order("starts_at");
    return "tutorId" in by ? q.eq("tutor_id", by.tutorId) : q.in("student_id", by.studentIds);
  };
  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;

  let events: CalendarEvent[];
  const { data: tutor } = await admin.from("tutors").select("id").eq("ical_token", parsed.data).maybeSingle();
  if (tutor) {
    const { data: lessons } = await fetchLessons({ tutorId: tutor.id });
    events = (lessons ?? []).map((l) => {
      const subject = l.booking?.offering?.subject?.name ?? "Lekcja";
      return {
        uid: `${l.id}@korki`,
        start: new Date(l.starts_at),
        end: new Date(l.ends_at),
        summary: `${subject}: ${l.student?.first_name ?? "uczeń"}${l.status === "scheduled" ? " (do opłacenia)" : ""}`,
        location: l.mode === "online" ? (l.meeting_url ?? "Online") : (l.address ?? undefined),
        url: `${appUrl}/tutor/lekcje/${l.id}`,
        cancelled: l.status === "cancelled",
      };
    });
  } else {
    const { data: profile } = await admin.from("profiles").select("id").eq("ical_token", parsed.data).maybeSingle();
    if (!profile) return new NextResponse("Not found", { status: 404 });
    // rodzic: dzieci, których jest płacącym; dorosły uczeń: on sam (parent_id = user_id); konto dziecka: user_id
    const { data: students } = await admin.from("students").select("id").or(`parent_id.eq.${profile.id},user_id.eq.${profile.id}`);
    const ids = (students ?? []).map((s) => s.id);
    const { data: lessons } = ids.length ? await fetchLessons({ studentIds: ids }) : { data: [] };
    const tutorIds = [...new Set((lessons ?? []).map((l) => l.tutor_id))];
    const { data: tutors } = tutorIds.length ? await admin.from("public_tutors").select("id, display_name").in("id", tutorIds) : { data: [] };
    const names = new Map((tutors ?? []).map((t) => [t.id, t.display_name]));
    const several = ids.length > 1;
    events = (lessons ?? []).map((l) => {
      const subject = l.booking?.offering?.subject?.name ?? "Lekcja";
      const who = several && l.student?.first_name ? ` (${l.student.first_name})` : "";
      return {
        uid: `${l.id}@korki`,
        start: new Date(l.starts_at),
        end: new Date(l.ends_at),
        summary: `${subject}${who}${l.status === "scheduled" ? ", do opłacenia" : ""}`,
        description: names.get(l.tutor_id) ? `Korepetytor: ${names.get(l.tutor_id)}` : undefined,
        location: l.mode === "online" ? "Online (link w aplikacji)" : (l.address ?? undefined),
        url: `${appUrl}/panel/lekcje/${l.id}`,
        cancelled: l.status === "cancelled",
      };
    });
  }

  return new NextResponse(buildCalendar({ name: `Lekcje ${BRAND_NAME}`, events }), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="korki.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
}
