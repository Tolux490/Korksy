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
  /** prośba o usunięcie konta (logowanie zablokowane, dane czekają na anonimizację) */
  isDeleted: boolean;
  /** konto z Google / Apple bez wybranej roli i zgód (dokończenie na /witaj) */
  signupIncomplete: boolean;
}

/** Zalogowany użytkownik z profilem; jedno zapytanie na żądanie (React cache). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, is_suspended, deletion_requested_at, signup_completed_at")
    .eq("id", claims.sub)
    .single();
  if (!profile) return null;

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    role: profile.role as UserRole,
    fullName: profile.full_name as string,
    isSuspended: profile.is_suspended as boolean,
    isDeleted: profile.deletion_requested_at !== null,
    signupIncomplete: profile.signup_completed_at === null,
  };
});

/** Wpuszcza tylko wskazane role; resztę odsyła na ich stronę główną. */
export async function requireRole(allowed: readonly UserRole[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/logowanie");
  if (user.isDeleted) redirect("/konto-usuniete");
  if (user.isSuspended) redirect("/konto-zawieszone");
  if (user.signupIncomplete) redirect("/witaj");
  if (!allowed.includes(user.role)) redirect(homePathFor(user.role));
  return user;
}
