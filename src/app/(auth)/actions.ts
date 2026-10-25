"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { interestsSchema } from "@/lib/interests";
import { allowAll, clientIp, TOO_MANY } from "@/lib/rate-limit";
import { homePathFor, safeNextPath, SIGNUP_ROLES, type UserRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export interface FormState {
  error?: string;
  message?: string;
}

const emailField = z.email({ error: "Podaj poprawny adres e-mail." }).trim().toLowerCase();

function callbackUrl(next?: string | null) {
  const url = new URL("/auth/callback", publicEnv().NEXT_PUBLIC_APP_URL);
  if (next) url.searchParams.set("next", next);
  return url.toString();
}

async function homeFor(userId: string, next: string | null): Promise<string> {
  if (next) return next;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("role").eq("id", userId).single();
  return homePathFor((data?.role as UserRole | undefined) ?? "parent");
}

// ---------------------------------------------------------------------------
// Logowanie hasłem
// ---------------------------------------------------------------------------

const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, { error: "Podaj hasło." }),
});

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await allowAll([["loginIp", await clientIp()], ["loginEmail", parsed.data.email]]))) return { error: TOO_MANY };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    return {
      error:
        error?.code === "email_not_confirmed"
          ? "Najpierw potwierdź adres e-mail. Link wysłaliśmy Ci po rejestracji."
          : "Nieprawidłowy e-mail lub hasło.",
    };
  }

  redirect(await homeFor(data.user.id, safeNextPath(formData.get("next"))));
}

// ---------------------------------------------------------------------------
// Magic link (tylko dla istniejących kont: rola wybierana jest przy rejestracji)
// ---------------------------------------------------------------------------

export async function sendMagicLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = emailField.safeParse(formData.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await allowAll([["magicLinkIp", await clientIp()], ["magicLinkEmail", parsed.data]]))) return { error: TOO_MANY };

  const supabase = await createClient();
  await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: { shouldCreateUser: false, emailRedirectTo: callbackUrl(safeNextPath(formData.get("next"))) },
  });

  // Ta sama odpowiedź niezależnie od tego, czy konto istnieje (bez ujawniania adresów).
  return { message: "Jeśli masz u nas konto, wysłaliśmy link do logowania. Sprawdź skrzynkę." };
}

// ---------------------------------------------------------------------------
// Google
// ---------------------------------------------------------------------------

export async function signInWithGoogle(formData: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(safeNextPath(formData.get("next"))) },
  });
  if (error || !data.url) redirect("/logowanie?error=google");
  redirect(data.url);
}

// ---------------------------------------------------------------------------
// Rejestracja
// ---------------------------------------------------------------------------

const signUpSchema = z.object({
  role: z.enum(SIGNUP_ROLES, { error: "Wybierz typ konta." }),
  fullName: z
    .string()
    .trim()
    .min(2, { error: "Podaj imię i nazwisko." })
    .max(120, { error: "Imię i nazwisko są za długie." }),
  email: emailField,
  password: z.string().min(8, { error: "Hasło musi mieć co najmniej 8 znaków." }).max(72),
  adultAndTerms: z.literal("on", { error: "Potwierdź, że masz 18 lat i akceptujesz regulamin." }),
  marketing: z.literal("on").optional(),
});

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { role, fullName, email, password } = parsed.data;
  // pola wyboru przedmiotów (wiele o tej samej nazwie, więc poza Object.fromEntries)
  const interests = interestsSchema.safeParse(formData.getAll("interests").map(String));
  if (!(await allowAll([["signupIp", await clientIp()]]))) return { error: TOO_MANY };
  // powrót np. na stronę zaproszenia /z/[kod]; korepetytor zawsze najpierw kreator
  const next = role === "tutor" ? "/onboarding/tutor" : safeNextPath(formData.get("next"));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // rolę (tylko parent / adult_student / tutor) i zgodę odczytuje trigger handle_new_user
      data: { full_name: fullName, role, marketing_consent: parsed.data.marketing === "on", interests: interests.success ? interests.data : [] },
      emailRedirectTo: callbackUrl(next),
    },
  });

  if (error) {
    if (error.code === "weak_password") return { error: "To hasło jest za słabe. Wybierz dłuższe albo trudniejsze do odgadnięcia." };
    return { error: "Nie udało się założyć konta. Spróbuj ponownie za chwilę." };
  }

  if (!data.session) {
    return { message: "Sprawdź skrzynkę. Kliknij link w e-mailu, żeby dokończyć rejestrację." };
  }
  redirect(next ?? homePathFor(role));
}

// ---------------------------------------------------------------------------
// Wylogowanie
// ---------------------------------------------------------------------------

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
