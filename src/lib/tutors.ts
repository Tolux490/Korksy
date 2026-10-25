import "server-only";
import { cache } from "react";
import { getNextSlots } from "@/lib/availability";
import type { Database } from "@/lib/database.types";
import { type SearchFilters, toSearchArgs } from "@/lib/search-params";
import { createClient } from "@/lib/supabase/server";

export type SearchResult = Database["public"]["Functions"]["search_tutors"]["Returns"][number];
export type PublicTutor = Database["public"]["Views"]["public_tutors"]["Row"];
export type Offering = Database["public"]["Tables"]["tutor_offerings"]["Row"] & {
  subject: { name: string; slug: string; name_genitive: string };
};

export type SearchResultWithSlot = SearchResult & { next_slot: string | null };

export async function searchTutors(filters: SearchFilters): Promise<{ results: SearchResultWithSlot[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_tutors", toSearchArgs(filters));
  if (error) throw new Error(`search_tutors: ${error.message}`);
  const nextSlots = await getNextSlots((data ?? []).map((t) => t.id));
  return {
    results: (data ?? []).map((t) => ({ ...t, next_slot: nextSlots.get(t.id) ?? null })),
    total: Number(data?.[0]?.total_count ?? 0),
  };
}

export const getSubjects = cache(async () => {
  const supabase = await createClient();
  // od najpopularniejszych (matematyka, angielski, …): w filtrach, przy rejestracji i w aplikacji
  const { data } = await supabase.from("subjects").select("id, name, slug, name_genitive, category").order("popularity", { ascending: false }).order("id");
  return data ?? [];
});

export interface TutorProfile {
  tutor: PublicTutor & { id: string; slug: string };
  offerings: Offering[];
  reviews: { id: string; rating: number; text: string | null; created_at: string }[];
  /** Liczba opinii z 1..5 gwiazdkami (indeks 0 = 1★). */
  ratingDistribution: number[];
}

/** Publiczny profil aktywnego korepetytora (widok public_tutors + oferty + ogólna dostępność). */
export const getTutorProfile = cache(async (slug: string): Promise<TutorProfile | null> => {
  const supabase = await createClient();
  const { data: tutor } = await supabase.from("public_tutors").select("*").eq("slug", slug).maybeSingle();
  if (!tutor?.id || !tutor.slug) return null;

  const [offerings, reviews, ratings] = await Promise.all([
    supabase
      .from("tutor_offerings")
      .select("*, subject:subjects(name, slug, name_genitive)")
      .eq("tutor_id", tutor.id)
      .order("subject_id"),
    supabase
      .from("reviews")
      .select("id, rating, text, created_at")
      .eq("tutor_id", tutor.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("reviews").select("rating").eq("tutor_id", tutor.id).limit(5000),
  ]);

  const ratingDistribution = [0, 0, 0, 0, 0];
  for (const r of ratings.data ?? []) ratingDistribution[r.rating - 1]++;

  return {
    tutor: tutor as TutorProfile["tutor"],
    offerings: (offerings.data ?? []) as Offering[],
    reviews: reviews.data ?? [],
    ratingDistribution,
  };
});
