import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { BRAND_NAME } from "@/lib/brand";
import { publicEnv } from "@/lib/env";
import { buildCalendar } from "@/lib/ical";
import { createClient } from "@/lib/supabase/server";

/** Plik .ics jednej lekcji do dodania do kalendarza (SPEC: potwierdzenie + .ics). RLS: płacący lub korepetytor. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/lessons/[id]/ics">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: lesson } = await supabase
    .from("lessons")
    .select("id, starts_at, ends_at, mode, address, meeting_url, status, booking:bookings(offering:tutor_offerings(subject:subjects(name)), tutor:tutors(display_name))")
    .eq("id", id)
    .in("status", ["confirmed", "scheduled", "completed"])
    .maybeSingle();
  if (!lesson) return new NextResponse("Not found", { status: 404 });

  const subject = lesson.booking?.offering?.subject?.name ?? "Lekcja";
  const tutor = lesson.booking?.tutor?.display_name ?? "";
  const ics = buildCalendar({
    name: BRAND_NAME,
    events: [
      {
        uid: `${lesson.id}@korki`,
        start: new Date(lesson.starts_at),
        end: new Date(lesson.ends_at),
        summary: `${subject}, ${tutor}`,
        location: lesson.mode === "online" ? (lesson.meeting_url ?? "Online") : (lesson.address ?? undefined),
        url: `${publicEnv().NEXT_PUBLIC_APP_URL}/panel`,
      },
    ],
  });
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="lekcja-${lesson.starts_at.slice(0, 10)}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
