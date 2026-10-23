"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { logAdminAction } from "@/lib/admin";
import { requireRole } from "@/lib/auth";
import type { Json } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

const kind = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

/**
 * Zmiana wartości w `settings` (SPEC.md "panel admina" pkt 7). Wartość to JSON; typ musi zostać ten sam
 * (liczba zostaje liczbą, obiekt obiektem) — kod czyta te klucze w konkretnym kształcie. null ↔ liczba dozwolone.
 */
export async function updateSetting(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const key = z.string().regex(/^[a-z0-9_]+$/).parse(formData.get("key"));
  const raw = String(formData.get("value") ?? "").trim();
  const comment = z.string().trim().min(5, { error: "Komentarz jest obowiązkowy (min. 5 znaków)." }).max(1000).safeParse(formData.get("comment"));
  if (!comment.success) return { error: comment.error.issues[0].message };

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { error: "To nie jest poprawny JSON (np. 24, null, {\"4\": 5})." };
  }

  const db = createAdminClient();
  const { data: current } = await db.from("settings").select("value").eq("key", key).single();
  if (!current) return { error: "Nie ma takiego ustawienia." };
  const before = kind(current.value);
  const after = kind(value);
  const nullable = [before, after].includes("null") && [before, after].every((k) => k === "null" || k === "number");
  if (before !== after && !nullable) return { error: `Wartość musi być typu ${before} (jak dotąd).` };
  if (typeof value === "number" && (!Number.isFinite(value) || value < 0)) return { error: "Liczba musi być nieujemna." };

  const { error } = await db.from("settings").update({ value: value as Json, updated_at: new Date().toISOString() }).eq("key", key);
  if (error) return { error: "Nie udało się zapisać." };
  await logAdminAction({
    actorId: admin.id,
    action: "setting_changed",
    targetType: "setting",
    targetId: key,
    comment: comment.data,
    details: { before: current.value, after: value },
  });
  revalidatePath("/admin/ustawienia");
  return { message: "Zapisano. Nowa wartość działa od następnej operacji." };
}
