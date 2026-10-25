import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { interestsSchema } from "@/lib/interests";
import { publicEnv } from "@/lib/env";
import { allowAll, clientIp, TOO_MANY } from "@/lib/rate-limit";
import { SIGNUP_ROLES } from "@/lib/roles";

const schema = z.object({
  role: z.enum(SIGNUP_ROLES, { error: "Wybierz typ konta." }),
  fullName: z.string().trim().min(2, { error: "Podaj imię i nazwisko." }).max(120, { error: "Imię i nazwisko są za długie." }),
  email: z.email({ error: "Podaj poprawny adres e-mail." }).trim().toLowerCase(),
  password: z.string().min(8, { error: "Hasło musi mieć co najmniej 8 znaków." }).max(72),
  adultAndTerms: z.literal(true, { error: "Potwierdź, że masz 18 lat i akceptujesz regulamin." }),
  marketing: z.boolean().default(false),
  /** slugi przedmiotów, które interesują rodzica / ucznia (zapisuje je wyzwalacz set_signup_interests) */
  interests: interestsSchema.default([]),
});

/**
 * POST /api/v1/auth/signup — rejestracja z aplikacji (te same pola, zgody i limity co formularz na stronie).
 * Po potwierdzeniu e-maila link prowadzi na stronę logowania z komunikatem; potem logowanie w aplikacji.
 */
export async function POST(request: NextRequest) {
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  if (!(await allowAll([["signupIp", await clientIp()]]))) return apiError(429, "rate_limited", TOO_MANY);

  const env = publicEnv();
  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.signUp({
    email: body.email,
    password: body.password,
    options: {
      // rolę (tylko parent / adult_student / tutor) i zgodę odczytuje trigger handle_new_user
      data: { full_name: body.fullName, role: body.role, marketing_consent: body.marketing, interests: body.interests },
      emailRedirectTo: new URL("/logowanie?potwierdzono=1", env.NEXT_PUBLIC_APP_URL).toString(),
    },
  });
  if (error) {
    if (error.code === "weak_password") return apiError(422, "weak_password", "To hasło jest za słabe. Wybierz dłuższe albo trudniejsze do odgadnięcia.");
    return apiError(422, "rejected", "Nie udało się założyć konta. Spróbuj ponownie za chwilę.");
  }
  return apiJson({
    confirmEmail: !data.session,
    message: data.session ? "Konto założone." : "Sprawdź skrzynkę. Kliknij link w e-mailu, a potem zaloguj się w aplikacji.",
  });
}
