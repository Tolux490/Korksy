import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { BRAND_NAME } from "@/lib/brand";
import { publicEnv } from "@/lib/env";
import { buildCalendar } from "@/lib/ical";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/ical/<token>.ics — prywatny kalendarz lekcji korepetytora do
 * subskrypcji w Google/Apple Calendar (SPEC.md: jednokierunkowy eksport).
 * Token jest sekretem jak hasło; można go wygenerować na nowo w /tutor/kalendarz.
 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/ical/[token]">) {
  const { token } = await ctx.params;
  const parsed = z.uuid().safeParse(token.replace(/\.ics$/, ""));
  if (!parsed.success) return new NextResponse("Not found", { status: 404 });

  // Kalendarze subskrybowane przez Google nie mają sesji — token zastępuje logowanie,
  // więc czytamy przez service role, ale wyłącznie lekcje właściciela tokenu.
  const admin = createAdminClient();
  const { data: tutor } = await admin.from("tutors").select("id").eq("ical_token", parsed.data).maybeSingle();
  if (!tutor) return new NextResponse("Not found", { status: 404 });

  const now = Date.now();
  const { data: lessons } = await admin
    .from("lessons")
    .select("id, starts_at, ends_at, status, mode, address, meeting_url, student:students(first_name), booking:bookings(offering:tutor_offerings(subject:subjects(name)))")
    .eq("tutor_id", tutor.id)
    .in("status", ["confirmed", "scheduled", "cancelled"])
    .gte("starts_at", new Date(now - 30 * 86_400_000).toISOString())
    .lte("starts_at", new Date(now + 180 * 86_400_000).toISOString())
    .order("starts_at");

  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
  const ics = buildCalendar({
    name: `Lekcje ${BRAND_NAME}`,
    events: (lessons ?? []).map((l) => {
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
    }),
  });

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="korki.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
}
