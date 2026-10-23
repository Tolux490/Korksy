import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { ChildItem } from "@/lib/api-types";
import { LEVEL_VALUES, levelLabel } from "@/lib/levels";

/** GET /api/v1/students — dzieci rodzica albo własny profil ucznia 18+ (dla kogo rezerwujemy, zarządzanie). */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const { data } = await auth.supabase.from("students").select("id, first_name, level, goals, notes").eq("parent_id", auth.user.id).order("created_at");
  return apiJson(
    (data ?? []).map(
      (s): ChildItem => ({ id: s.id, firstName: s.first_name, level: levelLabel(s.level), levelValue: s.level, goals: s.goals, notes: s.notes }),
    ),
  );
}

// dane minimalne dziecka: imię i poziom, bez nazwiska i daty urodzenia (SPEC.md "Małoletni")
const childSchema = z.object({
  firstName: z.string().trim().min(1, { error: "Podaj imię." }).max(60),
  level: z.enum(LEVEL_VALUES, { error: "Wybierz poziom." }),
  goals: z.string().trim().max(1000).default(""),
  notes: z.string().trim().max(1000).default(""),
});

/** POST /api/v1/students — nowy profil dziecka (tylko rodzic). */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["parent"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, childSchema);
  if (isResponse(body)) return body;
  const { error } = await auth.supabase.from("students").insert({
    parent_id: auth.user.id,
    first_name: body.firstName,
    level: body.level,
    goals: body.goals || null,
    notes: body.notes || null,
  });
  if (error) return apiError(422, "rejected", "Nie udało się dodać profilu. Spróbuj ponownie.");
  return apiJson({ message: `Dodano profil: ${body.firstName}.` });
}
