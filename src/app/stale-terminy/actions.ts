"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { acceptStanding, endStanding, proposeStanding, skipStandingLesson, updateStanding } from "@/lib/standing";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Podaj godzinę, np. 17:00." });

/** Rodzic potwierdza i płaci pierwszą lekcję (Stripe Checkout, powrót na /rezerwacja/sukces). */
export async function acceptStandingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["parent", "adult_student"]);
  if (!(await allow("booking", user.id))) return { error: TOO_MANY };
  const id = z.uuid().parse(formData.get("id"));
  const result = await acceptStanding(user, id, formData.get("payment") !== "manual");
  if (!result.ok) return { error: result.error };
  redirect(result.redirectTo);
}

export async function endStandingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  const result = await endStanding(user.id, z.uuid().parse(formData.get("id")));
  if (!result.ok) return { error: result.error };
  revalidatePath("/stale-terminy");
  return { message: "Zakończono." };
}

export async function skipStandingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  const result = await skipStandingLesson(user.id, z.uuid().parse(formData.get("lessonId")));
  if (!result.ok) return { error: result.error };
  revalidatePath("/stale-terminy");
  return { message: "Ten tydzień jest wolny." };
}

const updateSchema = z.object({ id: z.uuid(), weekday: z.coerce.number().int().min(1).max(7), start: time, from: z.iso.date({ error: "Podaj datę." }) });

export async function updateStandingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const result = await updateStanding(user.id, parsed.data.id, parsed.data.weekday, parsed.data.start, parsed.data.from);
  if (!result.ok) return { error: result.error };
  revalidatePath("/stale-terminy");
  return { message: "Zmieniono termin. Nieopłacone lekcje przenieśliśmy, opłacone zostały bez zmian." };
}

const proposeSchema = z.object({
  studentId: z.uuid(),
  offeringId: z.uuid({ error: "Wybierz przedmiot." }),
  weekday: z.coerce.number().int().min(1).max(7),
  start: time,
  duration: z.coerce.number().pipe(z.union([z.literal(45), z.literal(60), z.literal(90)])),
  mode: z.enum(["online", "at_tutor", "at_student"]),
  address: z.string().trim().max(200).optional(),
  firstDate: z.iso.date({ error: "Wybierz datę pierwszej lekcji." }),
  note: z.string().trim().max(500).optional(),
});

/** Korepetytor proponuje stały termin z karty ucznia. */
export async function proposeStandingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["tutor"]);
  const parsed = proposeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const result = await proposeStanding(user.id, parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/stale-terminy");
  return { message: "Wysłano propozycję. Rodzic potwierdzi ją w aplikacji albo na stronie." };
}
