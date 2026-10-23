import { type NextRequest, NextResponse } from "next/server";
import { authorizedCron } from "@/lib/cron";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/cron/expire-holds — co 5 min (pg_cron → pg_net, SPEC.md "Rezerwacja" pkt 3).
 * Blokady held po terminie → expired. Rezerwacja i tak wygasza je "leniwie",
 * więc cron tylko porządkuje stan dla rodziców i paneli.
 */
export async function POST(request: NextRequest) {
  if (!authorizedCron(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data, error } = await createAdminClient().rpc("expire_stale_holds", {});
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ expired: data });
}
