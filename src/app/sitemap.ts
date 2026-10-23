import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";
import { CITIES } from "@/lib/geo";
import { slugify } from "@/lib/slug";
import { createPublicClient } from "@/lib/supabase/public";

// Mapa strony zmienia się razem z bazą korepetytorów — generujemy przy żądaniu, cache 1 h.
export const revalidate = 3600;

/** Profile aktywnych korepetytorów + strony SEO dla kombinacji, które mają wyniki. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicEnv().NEXT_PUBLIC_APP_URL;
  const supabase = createPublicClient();
  const [{ data: tutors }, { data: offerings }, { data: subjects }] = await Promise.all([
    supabase.from("public_tutors").select("id, slug, city, district, created_at").eq("vacation_mode", false),
    supabase.from("tutor_offerings").select("tutor_id, subject_id"),
    supabase.from("subjects").select("id, slug"),
  ]);

  const subjectSlug = new Map((subjects ?? []).map((s) => [s.id, s.slug]));
  const tutorById = new Map((tutors ?? []).map((t) => [t.id, t]));
  const listings = new Set<string>();

  for (const o of offerings ?? []) {
    const tutor = tutorById.get(o.tutor_id);
    const subject = subjectSlug.get(o.subject_id);
    const city = CITIES.find((c) => c.slug === slugify(tutor?.city));
    if (!tutor || !subject || !city) continue;
    listings.add(`/korepetycje/${subject}/${city.slug}`);
    const district = city.districts.find((d) => d.slug === slugify(tutor.district));
    if (district) listings.add(`/korepetycje/${subject}/${city.slug}/${district.slug}`);
  }

  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/regulamin`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/polityka-prywatnosci`, changeFrequency: "yearly", priority: 0.2 },
    ...[...listings].sort().map((path) => ({ url: `${base}${path}`, changeFrequency: "daily" as const, priority: 0.8 })),
    ...(tutors ?? [])
      .filter((t) => t.slug)
      .map((t) => ({
        url: `${base}/korepetytor/${t.slug}`,
        lastModified: t.created_at ?? undefined,
        changeFrequency: "weekly" as const,
        priority: 0.6,
      })),
  ];
}
