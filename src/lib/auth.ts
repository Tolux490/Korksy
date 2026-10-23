import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { homePathFor, type UserRole } from "@/lib/roles";

export interface CurrentUser {
  id: string;
  email: string | null;
  role: UserRole;
  fullName: string;
  isSuspended: boolean;
}

/** Zalogowany użytkownik z profilem; jedno zapytanie na żądanie (React cache). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, is_suspended")
    .eq("id", claims.sub)
    .single();
  if (!profile) return null;

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    role: profile.role as UserRole,
    fullName: profile.full_name as string,
    isSuspended: profile.is_suspended as boolean,
  };
});

/** Wpuszcza tylko wskazane role; resztę odsyła na ich stronę główną. */
export async function requireRole(allowed: readonly UserRole[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/logowanie");
  if (user.isSuspended) redirect("/konto-zawieszone");
  if (!allowed.includes(user.role)) redirect(homePathFor(user.role));
  return user;
}
