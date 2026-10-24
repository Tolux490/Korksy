import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";
import type { SubjectItem, TutorCard } from "@/lib/api-types";
import { savedTutorIds } from "@/lib/favorites";
import { CITIES } from "@/lib/geo";
import { LEVELS } from "@/lib/levels";
import { parseSearchParams, SORTS } from "@/lib/search-params";
import { getSubjects, searchTutors } from "@/lib/tutors";

/**
 * GET /api/v1/tutors?przedmiot=&miasto=&forma=&strona= — wyszukiwarka (te same parametry co /szukaj).
 * Bez parametrów zwraca też listę przedmiotów do filtrów.
 */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const [{ results, total }, subjects, saved] = await Promise.all([
    searchTutors(parseSearchParams(params)),
    getSubjects(),
    savedTutorIds(auth.supabase, auth.user.id),
  ]);
  return apiJson({
    total,
    subjects: subjects.map((s): SubjectItem => ({ id: s.id, name: s.name, slug: s.slug })),
    // do filtrów w aplikacji (te same wartości co parametry /szukaj)
    cities: CITIES.map((c) => ({ slug: c.slug, name: c.name })),
    levels: LEVELS.map((l) => ({ value: l.value, label: l.label })),
    sorts: SORTS.map((s) => ({ value: s.value, label: s.label })),
    tutors: results.map(
      (t): TutorCard => ({
        slug: t.slug,
        name: t.display_name,
        photoUrl: t.photo_url,
        city: t.city,
        district: t.district,
        rating: t.rating_avg,
        ratingCount: t.rating_count ?? 0,
        priceFrom: t.price_from,
        subjects: t.subjects ?? [],
        modes: t.modes ?? [],
        verified: !!t.is_verified,
        nextSlot: t.next_slot,
        saved: saved.has(t.id),
      }),
    ),
  });
}
