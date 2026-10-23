import type { NextRequest } from "next/server";
import { z } from "zod";
import { DELETION_BLOCKERS, deletionBlockers, requestAccountDeletion } from "@/lib/account-deletion";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { allow, TOO_MANY } from "@/lib/rate-limit";

const DELETABLE = ["parent", "adult_student", "tutor"] as const;

/** GET /api/v1/me/deletion — czy konto można usunąć, a jeśli nie, co przeszkadza (jak /konto na stronie). */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, DELETABLE);
  if (!("user" in auth)) return auth;
  const blockers = await deletionBlockers(auth.user.id);
  return apiJson({ blockers: blockers.map((b) => DELETION_BLOCKERS[b] ?? b) });
}

const schema = z.object({
  confirm: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "USUŃ", { error: "Wpisz USUŃ, żeby potwierdzić." }),
});

/** POST /api/v1/me/deletion {confirm: "USUŃ"} — blokada od razu, anonimizacja po okresie karencji (wymóg App Store). */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, DELETABLE);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  if (!(await allow("accountDeletion", auth.user.id))) return apiError(429, "rate_limited", TOO_MANY);
  const result = await requestAccountDeletion(auth.user.id);
  if (!result.ok) {
    return apiError(422, "blocked", result.blockers.map((b) => DELETION_BLOCKERS[b] ?? "Nie udało się usunąć konta. Napisz do nas.").join(" "));
  }
  return apiJson({ message: "Konto usunięte. Po 30 dniach usuniemy dane osobowe." });
}
