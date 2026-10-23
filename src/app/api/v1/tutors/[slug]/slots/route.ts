import type { NextRequest } from "next/server";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import type { SlotDay } from "@/lib/api-types";
import { getAvailableSlots, LESSON_DURATIONS, type LessonDuration, todayInWarsaw } from "@/lib/availability";
import { toWarsaw } from "@/lib/warsaw-time";

/** GET /api/v1/tutors/<slug>/slots?duration=60 — wolne terminy na 14 dni (czas polski). */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/tutors/[slug]/slots">) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const duration = Number(request.nextUrl.searchParams.get("duration") ?? 60);
  if (!(LESSON_DURATIONS as readonly number[]).includes(duration)) return apiError(400, "invalid_duration", "Niepoprawna długość lekcji.");

  const { data: tutor } = await auth.supabase.from("public_tutors").select("id").eq("slug", (await ctx.params).slug).maybeSingle();
  if (!tutor?.id) return apiError(404, "not_found", "Nie znaleziono korepetytora.");
  const days = await getAvailableSlots(tutor.id, { durationMin: duration as LessonDuration, fromDate: todayInWarsaw(), days: 14 });
  return apiJson(
    (days ?? [])
      .filter((d) => d.slots.length > 0)
      .map((d): SlotDay => ({ date: d.date, slots: d.slots.map((start) => ({ start, time: toWarsaw(new Date(start)).time })) })),
  );
}
