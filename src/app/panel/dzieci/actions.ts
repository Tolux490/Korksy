"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { LEVEL_VALUES } from "@/lib/levels";
import { createClient } from "@/lib/supabase/server";

// Dane minimalne dziecka: imię i poziom, bez nazwiska i daty urodzenia (SPEC.md "Małoletni").
const childSchema = z.object({
  firstName: z.string().trim().min(1, { error: "Podaj imię." }).max(60),
  level: z.enum(LEVEL_VALUES, { error: "Wybierz poziom." }),
  goals: z.string().trim().max(1000).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export async function addChild(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["parent"]);
  const parsed = childSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.from("students").insert({
    parent_id: user.id,
    first_name: parsed.data.firstName,
    level: parsed.data.level,
    goals: parsed.data.goals || null,
    notes: parsed.data.notes || null,
  });
  if (error) return { error: "Nie udało się dodać profilu. Spróbuj ponownie." };

  revalidatePath("/panel", "layout");
  return { message: `Dodano profil: ${parsed.data.firstName}.` };
}

export async function removeChild(formData: FormData) {
  await requireRole(["parent"]);
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  // RLS przepuści tylko własne dziecko; FK nie pozwoli usunąć profilu z historią lekcji
  await supabase.from("students").delete().eq("id", id);
  revalidatePath("/panel", "layout");
}
