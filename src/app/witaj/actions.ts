"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor, safeNextPath, SIGNUP_ROLES } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  role: z.enum(SIGNUP_ROLES, { error: "Wybierz typ konta." }),
  fullName: z.string().trim().min(2, { error: "Podaj imię i nazwisko." }).max(120, { error: "Imię i nazwisko są za długie." }),
  adultAndTerms: z.literal("on", { error: "Potwierdź, że masz 18 lat i akceptujesz regulamin." }),
  marketing: z.literal("on").optional(),
});

/** Dokończenie rejestracji po logowaniu Google / Apple: rola, imię, zgody (to samo co w formularzu rejestracji). */
export async function completeSignup(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/logowanie");
  if (!user.signupIncomplete) redirect(homePathFor(user.role));

  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { role, fullName, marketing } = parsed.data;

  const { error } = await createAdminClient().rpc("complete_signup", {
    p_user_id: user.id,
    p_role: role,
    p_full_name: fullName,
    p_marketing: marketing === "on",
  });
  if (error) return { error: "Nie udało się zapisać. Spróbuj ponownie." };

  redirect(role === "tutor" ? "/onboarding/tutor" : (safeNextPath(formData.get("next")) ?? homePathFor(role)));
}
