import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LessonMode, TutorCard } from "@/lib/api-types";
import { getNextSlots } from "@/lib/availability";
import type { Database } from "@/lib/database.types";

type Db = SupabaseClient<Database>;

/** Cena za 60 min jak w wyszukiwarce (offering_price_60): 60 min albo przeliczona z 45 / 90. */
export function pricePer60(o: { price_45: number | null; price_60: number | null; price_90: number | null }): number | null {
  if (o.price_60 != null) return o.price_60;
  if (o.price_45 != null) return Math.round((o.price_45 * 60) / 45);
  if (o.price_90 != null) return Math.round((o.price_90 * 60) / 90);
  return null;
}

/** Id korepetytorów zapisanych przez użytkownika (RLS: tylko własne). */
export async function savedTutorIds(supabase: Db, userId: string): Promise<Set<string>> {
  const { data } = await supabase.from("favorite_tutors").select("tutor_id").eq("user_id", userId);
  return new Set((data ?? []).map((f) => f.tutor_id));
}

/** Ulubieni jako karty jak w wyszukiwarce, najnowsze na górze. */
export async function favoriteTutorCards(supabase: Db, userId: string): Promise<TutorCard[]> {
  const { data: favs } = await supabase.from("favorite_tutors").select("tutor_id, created_at").eq("user_id", userId).order("created_at", { ascending: false });
  const ids = (favs ?? []).map((f) => f.tutor_id);
  return tutorCards(supabase, ids, new Set(ids));
}

/**
 * Karty korepetytorów (jak w wyszukiwarce) w podanej kolejności; ci, którzy ukryli profil,
 * znikają z listy (widok public_tutors). saved: id z ulubionych użytkownika (serduszko).
 */
export async function tutorCards(supabase: Db, ids: string[], saved: ReadonlySet<string>): Promise<TutorCard[]> {
  if (!ids.length) return [];

  const [{ data: tutors }, { data: offerings }, nextSlots] = await Promise.all([
    supabase.from("public_tutors").select("id, slug, display_name, photo_url, city, district, rating_avg, rating_count, is_verified").in("id", ids),
    supabase.from("tutor_offerings").select("tutor_id, modes, price_45, price_60, price_90, subject:subjects(name)").in("tutor_id", ids),
    getNextSlots(ids),
  ]);
  const byId = new Map((tutors ?? []).map((t) => [t.id, t]));

  return ids.flatMap((id): TutorCard[] => {
    const t = byId.get(id);
    if (!t?.slug) return [];
    const own = (offerings ?? []).filter((o) => o.tutor_id === id);
    const prices = own.map(pricePer60).filter((p): p is number => p != null);
    return [
      {
        slug: t.slug,
        name: t.display_name ?? "",
        photoUrl: t.photo_url,
        city: t.city,
        district: t.district,
        rating: t.rating_avg,
        ratingCount: t.rating_count ?? 0,
        priceFrom: prices.length ? Math.min(...prices) : null,
        subjects: [...new Set(own.map((o) => o.subject?.name).filter((s): s is string => !!s))].sort(),
        modes: [...new Set(own.flatMap((o) => o.modes as LessonMode[]))],
        verified: !!t.is_verified,
        nextSlot: nextSlots.get(id) ?? null,
        saved: saved.has(id),
      },
    ];
  });
}
