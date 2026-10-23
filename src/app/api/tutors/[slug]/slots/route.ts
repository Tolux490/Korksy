import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAvailableSlots, LESSON_DURATIONS, todayInWarsaw } from "@/lib/availability";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/warsaw-time";

/** Maksymalnie 4 tygodnie do przodu na profilu (SPEC.md "Profil korepetytora", pkt 3). */
const MAX_WEEKS_AHEAD = 4;

const querySchema = z.object({
  duration: z.coerce.number().refine((d) => (LESSON_DURATIONS as readonly number[]).includes(d)),
  from: z.iso.date(),
  days: z.coerce.number().int().min(1).max(14).default(7),
});

/**
 * GET /api/tutors/[slug]/slots?duration=60&from=2026-10-05&days=7
 * Wolne terminy aktywnego korepetytora. Publiczne — pokazuje tylko wolne godziny.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/tutors/[slug]/slots">) {
  const { slug } = await ctx.params;
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "invalid_query" }, { status: 400 });

  const today = todayInWarsaw();
  const lastDay = addDays(today, MAX_WEEKS_AHEAD * 7 - 1);
  const from = parsed.data.from < today ? today : parsed.data.from;
  if (from > lastDay) return NextResponse.json({ error: "out_of_range" }, { status: 400 });
  const days = Math.min(parsed.data.days, Math.round((Date.parse(lastDay) - Date.parse(from)) / 86_400_000) + 1);

  const supabase = await createClient();
  const { data: tutor } = await supabase.from("public_tutors").select("id").eq("slug", slug).maybeSingle();
  if (!tutor?.id) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const slots = await getAvailableSlots(tutor.id, { durationMin: parsed.data.duration as 45 | 60 | 90, fromDate: from, days });
  return NextResponse.json(
    { timeZone: "Europe/Warsaw", from, days: slots ?? [] },
    { headers: { "Cache-Control": "no-store" } },
  );
}
