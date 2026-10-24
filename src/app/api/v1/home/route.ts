import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";
import type { LessonListItem, TutorCard } from "@/lib/api-types";
import { savedTutorIds, tutorCards } from "@/lib/favorites";
import { listLessons } from "@/lib/mobile";

const REBOOK_MAX = 6;

/**
 * GET /api/v1/home — ekran główny rodzica / ucznia 18+: najbliższa lekcja i „Zarezerwuj ponownie”
 * (korepetytorzy z ostatnich lekcji, potem ulubieni). RLS: tylko własne lekcje i lista ulubionych.
 */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["parent", "adult_student", "student_minor"]);
  if (!("user" in auth)) return auth;
  const [upcoming, { data: recent }, saved] = await Promise.all([
    listLessons(auth.supabase, auth.user, "upcoming", Date.now()),
    auth.supabase
      .from("lessons")
      .select("tutor_id")
      .in("status", ["confirmed", "completed", "paid_out"])
      .order("starts_at", { ascending: false })
      .limit(40),
    savedTutorIds(auth.supabase, auth.user.id),
  ]);
  const ids = [...new Set([...(recent ?? []).map((l) => l.tutor_id), ...saved])].slice(0, REBOOK_MAX);
  const rebook = auth.user.role === "student_minor" ? [] : await tutorCards(auth.supabase, ids, saved);
  return apiJson<{ next: LessonListItem | null; upcomingCount: number; rebook: TutorCard[] }>({
    next: upcoming[0] ?? null,
    upcomingCount: upcoming.length,
    rebook,
  });
}
