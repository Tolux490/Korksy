"use server";

import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

/** Zgłoszenie opinii do moderacji; tylko zalogowani, nie własnej. */
export async function reportReview(reviewId: string): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Zaloguj się, żeby zgłosić opinię." };
  if (user.isSuspended) return { error: "Konto zawieszone." };
  const id = z.uuid().safeParse(reviewId);
  if (!id.success) return { error: "Nie znaleziono opinii." };
  const { error } = await createAdminClient().rpc("report_review", { p_review_id: id.data, p_user_id: user.id });
  if (error) return { error: "Nie możesz zgłosić tej opinii." };
  return { message: "Dziękujemy, sprawdzimy tę opinię." };
}

/** Serduszko: dodaj / usuń korepetytora z ulubionych (rodzic, uczeń 18+; RLS: tylko własna lista). */
export async function toggleFavorite(tutorId: string, saved: boolean): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user || (user.role !== "parent" && user.role !== "adult_student")) return { error: "Zaloguj się jako rodzic albo uczeń, żeby zapisywać korepetytorów." };
  const id = z.uuid().safeParse(tutorId);
  if (!id.success) return { error: "Nie znaleziono korepetytora." };
  const supabase = await createClient();
  const { error } = saved
    ? await supabase.from("favorite_tutors").upsert({ user_id: user.id, tutor_id: id.data }, { onConflict: "user_id,tutor_id", ignoreDuplicates: true })
    : await supabase.from("favorite_tutors").delete().eq("user_id", user.id).eq("tutor_id", id.data);
  if (error) return { error: "Nie udało się zapisać." };
  revalidatePath("/panel/ulubieni");
  return { message: saved ? "Dodano do ulubionych." : "Usunięto z ulubionych." };
}
