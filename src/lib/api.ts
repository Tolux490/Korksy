import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import type { z } from "zod";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import type { ApiUser } from "@/lib/api-types";
import type { UserRole } from "@/lib/roles";

/**
 * API dla aplikacji mobilnej (/api/v1/*). Aplikacja loguje się w Supabase i wysyła
 * nagłówek Authorization: Bearer <access token>. Zapytania idą klientem z tym tokenem,
 * więc obowiązują te same reguły RLS co na stronie.
 */
export type ApiAuth = { user: ApiUser; supabase: SupabaseClient<Database> };

export function apiError(status: number, error: string, message?: string) {
  return NextResponse.json({ error, message }, { status, headers: { "Cache-Control": "no-store" } });
}

export function apiJson<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, { ...init, headers: { "Cache-Control": "no-store", ...init?.headers } });
}

/** Użytkownik z tokenu albo gotowa odpowiedź błędu (401 / 403). */
export async function apiAuth(
  request: NextRequest,
  roles?: readonly UserRole[],
  opts: { allowIncompleteSignup?: boolean } = {},
): Promise<ApiAuth | NextResponse> {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return apiError(401, "unauthorized", "Zaloguj się ponownie.");

  const env = publicEnv();
  const supabase = createSupabaseClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  const userId = data?.claims?.sub;
  if (error || !userId) return apiError(401, "unauthorized", "Sesja wygasła. Zaloguj się ponownie.");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, is_suspended, deletion_requested_at, signup_completed_at")
    .eq("id", userId)
    .single();
  if (!profile) return apiError(401, "unauthorized", "Nie znaleziono konta.");
  if (profile.is_suspended) return apiError(403, "suspended", "Konto jest zawieszone.");
  if (profile.deletion_requested_at) return apiError(403, "deleted", "Konto zostało usunięte.");
  // konto z Google / Apple bez roli: dostępne tylko /me i dokończenie rejestracji
  if (!profile.signup_completed_at && !opts.allowIncompleteSignup) return apiError(403, "signup_incomplete", "Dokończ rejestrację: wybierz rodzaj konta.");
  const role = profile.role as UserRole;
  if (roles && !roles.includes(role)) return apiError(403, "forbidden", "Ta funkcja jest niedostępna dla Twojego konta.");

  return {
    user: {
      id: userId,
      email: typeof data.claims.email === "string" ? data.claims.email : null,
      role,
      fullName: profile.full_name,
      signupIncomplete: !profile.signup_completed_at,
    },
    supabase,
  };
}

/** Treść żądania JSON sprawdzona schematem Zod albo odpowiedź 400. */
export async function apiBody<T>(request: NextRequest, schema: z.ZodType<T>): Promise<T | NextResponse> {
  const raw = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : apiError(400, "invalid_body", parsed.error.issues[0]?.message ?? "Niepoprawne dane.");
}

/** Wynik funkcji serwera ({ ok, message } / { ok, error }) jako odpowiedź API. */
export function apiResult(result: { ok: true; message: string } | { ok: false; error: string }) {
  return result.ok ? apiJson({ message: result.message }) : apiError(422, "rejected", result.error);
}

export const isResponse = (value: unknown): value is NextResponse => value instanceof NextResponse;
