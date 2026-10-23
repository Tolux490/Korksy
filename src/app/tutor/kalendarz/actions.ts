"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { StepState } from "@/app/onboarding/tutor/actions";
import { todayInWarsaw } from "@/lib/availability";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/warsaw-time";

const MAX_VACATION_DAYS = 60;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Podaj godzinę." });
const date = z.iso.date({ error: "Podaj datę." });

const exceptionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("urlop"), from: date, to: date }),
  z.object({ kind: z.literal("blokada"), date, start: time, end: time }),
  z.object({ kind: z.literal("dodatkowe"), date, start: time, end: time }),
]);

export async function addException(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const parsed = exceptionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const x = parsed.data;
  const today = todayInWarsaw();

  let rows: { tutor_id: string; date: string; type: "blocked" | "extra"; start_time: string | null; end_time: string | null }[];
  if (x.kind === "urlop") {
    if (x.to < x.from) return { error: "Koniec urlopu musi być po początku." };
    if (x.from < today) return { error: "Urlop nie może zaczynać się w przeszłości." };
    const dates: string[] = [];
    for (let d = x.from; d <= x.to; d = addDays(d, 1)) dates.push(d);
    if (dates.length > MAX_VACATION_DAYS) return { error: `Urlop może trwać najwyżej ${MAX_VACATION_DAYS} dni naraz.` };
    rows = dates.map((d) => ({ tutor_id: user.id, date: d, type: "blocked", start_time: null, end_time: null }));
  } else {
    if (x.end <= x.start) return { error: "Koniec musi być po początku." };
    if (x.date < today) return { error: "Data nie może być w przeszłości." };
    rows = [
      {
        tutor_id: user.id,
        date: x.date,
        type: x.kind === "blokada" ? "blocked" : "extra",
        start_time: x.start,
        end_time: x.end,
      },
    ];
  }

  const supabase = await createClient();
  if (x.kind === "urlop") {
    // dni już zablokowanych w całości pomijamy (unikalny indeks częściowy w bazie)
    const { data: existing } = await supabase
      .from("availability_exceptions")
      .select("date")
      .eq("tutor_id", user.id)
      .eq("type", "blocked")
      .is("start_time", null)
      .gte("date", x.from)
      .lte("date", x.to);
    const taken = new Set((existing ?? []).map((e) => e.date));
    rows = rows.filter((r) => !taken.has(r.date));
    if (rows.length === 0) return { message: "Te dni są już oznaczone jako urlop." };
  }
  const { error } = await supabase.from("availability_exceptions").insert(rows);
  if (error) return { error: "Nie udało się zapisać. Spróbuj ponownie." };

  revalidatePath("/tutor/kalendarz");
  return { message: x.kind === "urlop" ? `Dodano urlop (${rows.length} dni).` : "Zapisano." };
}

export async function deleteExceptions(formData: FormData) {
  const user = await requireRole(["tutor"]);
  const ids = z.array(z.uuid()).min(1).parse(String(formData.get("ids")).split(","));
  const supabase = await createClient();
  await supabase.from("availability_exceptions").delete().in("id", ids).eq("tutor_id", user.id);
  revalidatePath("/tutor/kalendarz");
}

/** Nowy adres kalendarza iCal — stary przestaje działać (np. gdy wyciekł). */
export async function regenerateIcalToken() {
  const user = await requireRole(["tutor"]);
  // ical_token nie ma grantu kolumnowego dla użytkownika — zmienia go tylko serwer
  await createAdminClient().from("tutors").update({ ical_token: crypto.randomUUID() }).eq("id", user.id);
  revalidatePath("/tutor/kalendarz");
}
