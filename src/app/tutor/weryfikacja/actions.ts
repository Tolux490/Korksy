"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

/** Po wgraniu pliku do prywatnego bucketu: zgłoszenie do kolejki weryfikacji (funkcja sprawdza folder = id). */
export async function submitVerification(path: string): Promise<FormState> {
  const user = await requireRole(["tutor"]);
  const parsed = z.string().min(3).max(300).safeParse(path);
  if (!parsed.success || !parsed.data.startsWith(`${user.id}/`)) return { error: "Nieprawidłowy plik." };
  const { error } = await createAdminClient().rpc("submit_verification", { p_tutor_id: user.id, p_document_path: parsed.data });
  if (error) return { error: "Nie udało się wysłać dokumentu." };
  revalidatePath("/tutor/weryfikacja");
  return { message: "Dokument wysłany. Zwykle sprawdzamy go w 1–2 dni robocze." };
}
