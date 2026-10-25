import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/database.types";
import type { UserRole } from "@/lib/roles";
import { getSubjects } from "@/lib/tutors";

type Db = SupabaseClient<Database>;

/** Kto wybiera przedmioty, które go interesują (korepetytor ma swoje przedmioty w ofercie). */
export const INTEREST_ROLES = ["parent", "adult_student"] as const satisfies readonly UserRole[];

export const interestsSchema = z.array(z.string().trim().max(40)).max(20, { error: "Wybierz najwyżej 20 przedmiotów." });

/** Slugi wybranych przedmiotów w kolejności popularności (jak lista przedmiotów). */
export async function myInterests(supabase: Db, userId: string): Promise<string[]> {
  const [{ data }, subjects] = await Promise.all([
    supabase.from("profiles").select("interest_subject_ids").eq("id", userId).single(),
    getSubjects(),
  ]);
  const ids = new Set(data?.interest_subject_ids ?? []);
  return subjects.filter((s) => ids.has(s.id)).map((s) => s.slug);
}

/** Zapis wyboru (grant kolumnowy: interest_subject_ids); nieznane slugi pomija. */
export async function saveInterests(supabase: Db, userId: string, slugs: string[]): Promise<boolean> {
  const wanted = new Set(slugs);
  const ids = (await getSubjects()).filter((s) => wanted.has(s.slug)).map((s) => s.id);
  const { error } = await supabase.from("profiles").update({ interest_subject_ids: ids }).eq("id", userId);
  return !error;
}
