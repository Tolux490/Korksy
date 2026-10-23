"use server";

import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { USER_ROLES } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

const schema = z
  .object({
    password: z.string().min(8, { error: "Hasło musi mieć co najmniej 8 znaków." }).max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { error: "Hasła się różnią.", path: ["confirm"] });

/** Nowe hasło dla zalogowanego użytkownika (także po linku resetu z panelu admina). */
export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole(USER_ROLES);
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "weak_password") return { error: "To hasło jest za słabe. Wybierz dłuższe albo trudniejsze do odgadnięcia." };
    if (error.code === "same_password") return { error: "Nowe hasło musi się różnić od obecnego." };
    return { error: "Nie udało się zmienić hasła." };
  }
  return { message: "Hasło zmienione." };
}
