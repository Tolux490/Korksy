"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; // bez 0/O, 1/l/I
const code = () => Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** Nowy jednorazowy kod zaproszenia (RLS: korepetytor wstawia tylko swoje). */
export async function createInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["tutor"]);
  const label = z.string().trim().max(120).parse(formData.get("label") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.from("invites").insert({ tutor_id: user.id, code: code(), email: label || null });
  if (error) return { error: "Nie udało się utworzyć zaproszenia." };
  revalidatePath("/tutor/uczniowie");
  return { message: "Zaproszenie gotowe. Skopiuj link albo pokaż kod QR." };
}

export async function deleteInvite(formData: FormData) {
  await requireRole(["tutor"]);
  const id = z.uuid().parse(formData.get("inviteId"));
  const supabase = await createClient();
  await supabase.from("invites").delete().eq("id", id);
  revalidatePath("/tutor/uczniowie");
}
