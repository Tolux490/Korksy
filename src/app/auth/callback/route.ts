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

  let target = safeNextPath(searchParams.get("next"));
  if (!target) {
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
    target = homePathFor((profile?.role as UserRole | undefined) ?? "parent");
  }
  return NextResponse.redirect(new URL(target, origin));
}
