import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { SIGNUP_ROLES } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  role: z.enum(SIGNUP_ROLES, { error: "Wybierz typ konta." }),
  fullName: z.string().trim().min(2, { error: "Podaj imię i nazwisko." }).max(120),
  adultAndTerms: z.literal(true, { error: "Potwierdź, że masz 18 lat i akceptujesz regulamin." }),
  marketing: z.boolean().default(false),
});

/** POST /api/v1/me/complete-signup — to samo co /witaj na stronie: rola, imię, zgody (jednorazowo). */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, undefined, { allowIncompleteSignup: true });
  if (!("user" in auth)) return auth;
  if (!auth.user.signupIncomplete) return apiError(409, "already_completed", "Rejestracja jest już zakończona.");
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const { error } = await createAdminClient().rpc("complete_signup", {
    p_user_id: auth.user.id,
    p_role: body.role,
    p_full_name: body.fullName,
    p_marketing: body.marketing,
  });
  if (error) return apiError(422, "rejected", "Nie udało się zapisać. Spróbuj ponownie.");
  return apiJson({ ...auth.user, role: body.role, fullName: body.fullName, signupIncomplete: false });
}
