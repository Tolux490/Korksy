import type { NextRequest } from "next/server";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import type { LessonMode, TutorDetail } from "@/lib/api-types";
import { DURATIONS } from "@/lib/booking/pricing";
import { getTutorProfile } from "@/lib/tutors";

/** GET /api/v1/tutors/<slug> — profil korepetytora z ofertą i opiniami. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/tutors/[slug]">) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const profile = await getTutorProfile((await ctx.params).slug);
  if (!profile) return apiError(404, "not_found", "Nie znaleziono korepetytora.");
  const t = profile.tutor;
  // RLS: płacący widzi tylko własne rezerwacje, więc to lista jego dzieci
  const { data: trials } = await auth.supabase
    .from("bookings")
    .select("student_id")
    .eq("tutor_id", t.id)
    .eq("type", "trial")
    .not("status", "in", "(cancelled,expired)");
  return apiJson<TutorDetail>({
    slug: t.slug,
    name: t.display_name ?? "Korepetytor",
    photoUrl: t.photo_url,
    bio: t.bio,
    education: t.education,
    experience: t.experience,
    city: t.city,
    district: t.district,
    rating: t.rating_avg,
    ratingCount: t.rating_count ?? 0,
    verified: !!t.is_verified,
    trialPricePct: t.trial_price_pct,
    trialUsedBy: [...new Set((trials ?? []).map((b) => b.student_id))],
    cancellationWindowH: t.cancellation_window_h ?? 24,
    offerings: profile.offerings.map((o) => ({
      id: o.id,
      subject: o.subject?.name ?? "Lekcja",
      modes: o.modes as LessonMode[],
      prices: DURATIONS.flatMap((d) => (o[`price_${d}`] != null ? [{ duration: d, price: o[`price_${d}`]! }] : [])),
    })),
    reviews: profile.reviews.map((r) => ({ rating: r.rating, text: r.text, createdAt: r.created_at })),
  });
}
