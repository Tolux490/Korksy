"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { DELETION_BLOCKERS, requestAccountDeletion } from "@/lib/account-deletion";
import { requireRole } from "@/lib/auth";
import { interestsSchema, saveInterests } from "@/lib/interests";
import { CATEGORIES } from "@/lib/notifications/categories";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { USER_ROLES } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);

const schema = z.object({
  fullName: z.string().trim().min(2, { error: "Podaj imię i nazwisko." }).max(120),
  phone: optional(20).refine((v) => v === null || /^\+?[\d\s-]{7,20}$/.test(v), { error: "Numer telefonu wygląda na niepoprawny." }),
  city: optional(80),
  marketing: z.literal("on").optional(),
});

/** Dane konta (grant kolumnowy: full_name, phone, city, marketing_consent — nic więcej). */
export async function updateAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(USER_ROLES);
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update(
      user.role === "student_minor"
        ? { full_name: d.fullName }
        : { full_name: d.fullName, phone: d.phone, city: d.city, marketing_consent: d.marketing === "on" },
    )
    .eq("id", user.id);
  if (error) return { error: "Nie udało się zapisać zmian." };
  revalidatePath("/", "layout");
  return { message: "Zapisano." };
}

/** Nowy prywatny link kalendarza (stary przestaje działać). ical_token nie ma grantu kolumnowego, zmienia go serwer. */
export async function regenerateMyIcalToken() {
  const user = await requireRole(USER_ROLES);
  await createAdminClient().from("profiles").update({ ical_token: crypto.randomUUID() }).eq("id", user.id);
  revalidatePath("/panel");
}

/** Usunięcie konta na prośbę użytkownika: blokada od razu, anonimizacja po okresie karencji (cron). */
export async function deleteMyAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "USUŃ") return { error: "Wpisz USUŃ, żeby potwierdzić." };
  if (!(await allow("accountDeletion", user.id))) return { error: TOO_MANY };
  const result = await requestAccountDeletion(user.id);
  if (!result.ok) return { error: result.blockers.map((b) => DELETION_BLOCKERS[b] ?? "Nie udało się usunąć konta. Napisz do nas.").join(" ") };
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/konto-usuniete");
}

/** Ustawienia powiadomień z formularza (pola "<kategoria>.push" / "<kategoria>.email"; grant kolumnowy: notification_prefs). */
export async function updateNotificationPrefs(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(USER_ROLES);
  const prefs = Object.fromEntries(
    CATEGORIES.map((c) => [c.id, { push: formData.get(`${c.id}.push`) === "on", email: c.lockedEmail || formData.get(`${c.id}.email`) === "on" }]),
  );
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ notification_prefs: prefs }).eq("id", user.id);
  if (error) return { error: "Nie udało się zapisać ustawień." };
  revalidatePath("/konto");
  return { message: "Zapisano ustawienia powiadomień." };
}

export async function updateInterests(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["parent", "adult_student"]);
  const parsed = interestsSchema.safeParse(formData.getAll("interests").map(String));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await saveInterests(await createClient(), user.id, parsed.data))) return { error: "Nie udało się zapisać przedmiotów." };
  revalidatePath("/konto");
  return { message: "Zapisano przedmioty." };
}
