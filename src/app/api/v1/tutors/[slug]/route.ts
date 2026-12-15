import type { NextRequest } from "next/server";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import type { LessonMode, TutorDetail } from "@/lib/api-types";
import { DURATIONS, packagePrice } from "@/lib/booking/pricing";
import { SERIES_WEEKS } from "@/lib/booking/series";
import { getSettings } from "@/lib/settings";
import { getTutorProfile } from "@/lib/tutors";
import { walletBalance } from "@/lib/wallet";

/** GET /api/v1/tutors/<slug> — profil korepetytora z ofertą i opiniami. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/tutors/[slug]">) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const profile = await getTutorProfile((await ctx.params).slug);
  if (!profile) return apiError(404, "not_found", "Nie znaleziono korepetytora.");
  const t = profile.tutor;
  const payer = auth.user.role === "parent" || auth.user.role === "adult_student";
  // RLS: płacący widzi tylko własne rezerwacje i pakiety, więc to dane jego dzieci
  const [{ data: trials }, { data: packages }, balance, { data: fav }, settings] = await Promise.all([
    auth.supabase.from("bookings").select("student_id").eq("tutor_id", t.id).eq("type", "trial").not("status", "in", "(cancelled,expired)"),
    payer
      ? auth.supabase
          .from("package_purchases")
          .select("id, student_id, lessons_total, lessons_used, valid_until, booking:bookings!inner(offering_id, duration_min, status)")
          .eq("tutor_id", t.id)
          .eq("status", "active")
          .eq("booking.status", "confirmed")
          .gt("valid_until", new Date().toISOString())
      : Promise.resolve({ data: [] }),
    payer ? walletBalance(auth.user.id) : Promise.resolve(0),
    auth.supabase.from("favorite_tutors").select("tutor_id").eq("user_id", auth.user.id).eq("tutor_id", t.id).maybeSingle(),
    getSettings(),
  ]);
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
    saved: !!fav,
    trialPricePct: t.trial_price_pct,
    trialUsedBy: [...new Set((trials ?? []).map((b) => b.student_id))],
    cancellationWindowH: t.cancellation_window_h ?? 24,
    offerings: profile.offerings.map((o) => ({
      id: o.id,
      subject: o.subject?.name ?? "Lekcja",
      modes: o.modes as LessonMode[],
      prices: DURATIONS.flatMap((d) =>
        o[`price_${d}`] != null
          ? [{ duration: d, price: o[`price_${d}`]!, package4: packagePrice(o, d, 4), package8: packagePrice(o, d, 8) }]
          : [],
      ),
    })),
    packages: (packages ?? [])
      .filter((p) => p.lessons_used < p.lessons_total)
      .map((p) => ({
        id: p.id,
        studentId: p.student_id,
        offeringId: p.booking.offering_id ?? "",
        duration: p.booking.duration_min,
        left: p.lessons_total - p.lessons_used,
        total: p.lessons_total,
        validUntil: p.valid_until,
      })),
    walletBalance: balance,
    seriesWeeks: [...SERIES_WEEKS],
    directPayment: !settings.online_payments,
    memberSince: t.created_at,
    ratingDistribution: profile.ratingDistribution,
    reviews: profile.reviews.map((r) => ({ id: r.id, rating: r.rating, text: r.text, createdAt: r.created_at })),
  });
}
