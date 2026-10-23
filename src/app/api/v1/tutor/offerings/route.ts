import type { NextRequest } from "next/server";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { offeringSchema } from "@/lib/tutor-forms";

/**
 * POST /api/v1/tutor/offerings — nowy przedmiot z cenami (jak kreator na stronie).
 * Ceny w złotych jako tekst ("80", "79,50"), rabaty pakietów w procentach.
 */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const parsed = offeringSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "invalid_body", parsed.error.issues[0]?.message ?? "Sprawdź pola.");
  const o = parsed.data;
  const { error } = await auth.supabase.from("tutor_offerings").insert({
    tutor_id: auth.user.id,
    subject_id: o.subjectId,
    levels: o.levels,
    modes: o.modes,
    price_45: o.price45,
    price_60: o.price60,
    price_90: o.price90,
    package4_discount_pct: o.package4,
    package8_discount_pct: o.package8,
  });
  if (error?.code === "23505") return apiError(422, "rejected", "Ten przedmiot jest już na liście. Usuń go, żeby zmienić ceny.");
  if (error) return apiError(422, "rejected", "Nie udało się dodać przedmiotu.");
  return apiJson({ message: "Dodano przedmiot." });
}
