"use server";

import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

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
