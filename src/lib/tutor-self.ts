import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { computeOnboarding } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";

/** Pełne dane własnego profilu korepetytora (RLS: tylko właściciel) + postęp kreatora. */
export async function getOwnTutor(userId: string, client?: SupabaseClient<Database>) {
  // strona: klient z ciasteczek; aplikacja: klient z tokenem (RLS korepetytora)
  const supabase = client ?? (await createClient());
  const [profile, tutor, offerings, rules] = await Promise.all([
    supabase.from("profiles").select("full_name, phone").eq("id", userId).single(),
    supabase.from("tutors").select("*").eq("id", userId).single(),
    supabase
      .from("tutor_offerings")
      .select("*, subject:subjects(name, slug)")
      .eq("tutor_id", userId)
      .order("created_at"),
    supabase
      .from("availability_rules")
      .select("id, weekday, start_time, end_time")
      .eq("tutor_id", userId)
      .order("weekday")
      .order("start_time"),
  ]);
  if (!profile.data || !tutor.data) throw new Error("Brak profilu korepetytora");

  const progress = computeOnboarding({
    fullName: profile.data.full_name,
    city: tutor.data.city,
    bio: tutor.data.bio,
    address: tutor.data.address,
    travelRadiusKm: tutor.data.travel_radius_km,
    offerings: offerings.data ?? [],
    availabilityRules: rules.data?.length ?? 0,
    status: tutor.data.status,
  });

  return {
    profile: profile.data,
    tutor: tutor.data,
    offerings: offerings.data ?? [],
    rules: rules.data ?? [],
    progress,
  };
}

export type OwnTutor = Awaited<ReturnType<typeof getOwnTutor>>;
