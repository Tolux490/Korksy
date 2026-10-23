import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

const feedUrl = (token: string) => `${publicEnv().NEXT_PUBLIC_APP_URL}/api/ical/${token}.ics`;

/**
 * GET /api/v1/me/calendar — prywatny link kalendarza z lekcjami (korepetytor: jego lekcje,
 * rodzic: lekcje wszystkich dzieci). Do subskrypcji w Google / Apple Calendar.
 */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const { data } =
    auth.user.role === "tutor"
      ? await auth.supabase.from("tutors").select("ical_token").eq("id", auth.user.id).single()
      : await auth.supabase.from("profiles").select("ical_token").eq("id", auth.user.id).single();
  return apiJson({ url: data?.ical_token ? feedUrl(data.ical_token) : null });
}

/** POST /api/v1/me/calendar — nowy link (stary przestaje działać); token zmienia tylko serwer. */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const token = crypto.randomUUID();
  const db = createAdminClient();
  if (auth.user.role === "tutor") await db.from("tutors").update({ ical_token: token }).eq("id", auth.user.id);
  else await db.from("profiles").update({ ical_token: token }).eq("id", auth.user.id);
  return apiJson({ url: feedUrl(token) });
}
