"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { SERIES_WEEKS } from "@/lib/booking/series";
import { startBooking } from "@/lib/booking/start";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { PAYER_ROLES } from "@/lib/roles";

const bookingSchema = z
  .object({
    tutorSlug: z.string().min(1),
    offeringId: z.uuid({ error: "Wybierz przedmiot." }),
    studentId: z.uuid({ error: "Wybierz, dla kogo jest lekcja." }),
    start: z.iso.datetime(),
    duration: z.coerce.number().pipe(z.union([z.literal(45), z.literal(60), z.literal(90)])),
    mode: z.enum(["online", "at_tutor", "at_student"], { error: "Wybierz formę zajęć." }),
    kind: z.enum(["single", "trial", "series", "package4", "package8", "from_package"]),
    weeks: z.coerce
      .number()
      .refine((w) => (SERIES_WEEKS as readonly number[]).includes(w))
      .optional(),
    seriesPayment: z.enum(["upfront", "weekly"]).optional(),
    packageId: z.uuid().optional(),
    address: z.string().trim().max(200).optional(),
    notes: z.string().trim().max(2000).optional(),
    consent: z.literal("on", { error: "Zaznacz zgodę na rozpoczęcie usługi przed upływem 14 dni." }),
    useWallet: z
      .literal("on")
      .optional()
      .transform((v) => v === "on"),
  })
  .refine((b) => b.mode !== "at_student" || (b.address?.length ?? 0) >= 5, {
    error: "Podaj adres, pod który ma przyjechać korepetytor.",
    path: ["address"],
  })
  .refine((b) => b.kind !== "series" || (b.weeks && b.seriesPayment), { error: "Wybierz liczbę tygodni i sposób płatności." })
  .refine((b) => b.kind !== "from_package" || b.packageId, { error: "Wybierz pakiet." });

export async function bookLesson(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(PAYER_ROLES);
  const parsed = bookingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await allow("booking", user.id))) return { error: TOO_MANY };

  const result = await startBooking(user, parsed.data);
  if (!result.ok) return { error: result.error };
  redirect(result.redirectTo);
}
