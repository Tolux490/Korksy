"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { LEVEL_VALUES } from "@/lib/levels";
import { PAYER_ROLES } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const schema = z.union([
  z.object({ code: z.string().regex(/^[A-Za-z0-9]{6,16}$/), studentId: z.uuid() }),
  z.object({
    code: z.string().regex(/^[A-Za-z0-9]{6,16}$/),
    firstName: z.string().trim().min(1, { error: "Podaj imię ucznia." }).max(60),
    level: z.enum(LEVEL_VALUES, { error: "Wybierz poziom." }),
  }),
]);

const ERRORS: Record<string, string> = {
  invite_used: "Ten link został już wykorzystany. Poproś korepetytora o nowy.",
  invite_not_found: "Nie ma takiego zaproszenia.",
  own_invite: "To Twoje własne zaproszenie.",
};

/** Przyjęcie zaproszenia: istniejący profil ucznia albo nowy (imię + poziom), potem rezerwacja. */
export async function acceptInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(PAYER_ROLES);
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues.at(-1)?.message ?? "Sprawdź formularz." };
  const input = parsed.data;

  let studentId: string;
  if ("studentId" in input) {
    studentId = input.studentId;
  } else {
    const { data, error } = await (await createClient())
      .from("students")
      .insert({ parent_id: user.id, first_name: input.firstName, level: input.level })
      .select("id")
      .single();
    if (error || !data) return { error: "Nie udało się dodać profilu ucznia." };
    studentId = data.id;
  }

  const db = createAdminClient();
  const { data, error } = await db.rpc("accept_invite", { p_code: input.code, p_payer_id: user.id, p_student_id: studentId });
  if (error || !data?.[0]) {
    const key = Object.keys(ERRORS).find((k) => error?.message.includes(k));
    return { error: key ? ERRORS[key] : "Nie udało się przyjąć zaproszenia." };
  }
  const { data: tutor } = await db.from("tutors").select("slug").eq("id", data[0].tutor_id).single();
  redirect(`/korepetytor/${tutor?.slug}?zaproszenie=${data[0].outcome}#terminy`);
}
