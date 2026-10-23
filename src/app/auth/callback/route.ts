import { type NextRequest, NextResponse } from "next/server";
import { homePathFor, safeNextPath, type UserRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

/** Powrót z magic linka, potwierdzenia e-maila i logowania Google (PKCE). */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (!code) return NextResponse.redirect(new URL("/logowanie?error=link", origin));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(new URL("/logowanie?error=link", origin));

  const { data: profile } = await supabase.from("profiles").select("role, signup_completed_at").eq("id", data.user.id).single();
  let target = safeNextPath(searchParams.get("next"));
  // nowe konto z Google / Apple: najpierw rola i zgody
  if (profile && !profile.signup_completed_at) {
    return NextResponse.redirect(new URL(target ? `/witaj?next=${encodeURIComponent(target)}` : "/witaj", origin));
  }
  target ??= homePathFor((profile?.role as UserRole | undefined) ?? "parent");
  return NextResponse.redirect(new URL(target, origin));
}
