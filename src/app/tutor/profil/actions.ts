"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { meetingLinkSchema } from "@/lib/meeting-link";
import { createClient } from "@/lib/supabase/server";

/** Własny link do lekcji online (Zoom, Meet…); pusty = pokój Jitsi dla każdej lekcji. */
export async function updateMeetingLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["tutor"]);
  const parsed = meetingLinkSchema.safeParse(String(formData.get("meetingLink") ?? ""));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("tutors").update({ meeting_link: parsed.data }).eq("id", user.id);
  if (error) return { error: "Ten link nie pasuje. Wklej link https do Zooma, Google Meet, Teams, Whereby albo Jitsi." };
  revalidatePath("/tutor/profil");
  return { message: parsed.data ? "Zapisano. Lekcje online, także już opłacone, prowadzą teraz pod ten link." : "Zapisano. Każda lekcja online dostanie własny pokój Jitsi." };
}
