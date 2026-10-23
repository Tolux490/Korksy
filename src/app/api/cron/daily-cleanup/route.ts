import { type NextRequest, NextResponse } from "next/server";
import { anonymizeDueAccounts } from "@/lib/account-deletion";
import { authorizedCron } from "@/lib/cron";
import { createAdminClient } from "@/lib/supabase/admin";

/** POST /api/cron/daily-cleanup — anonimizacja kont po okresie karencji i stare liczniki limitów (raz dziennie). */
export async function POST(request: NextRequest) {
  if (!authorizedCron(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: rateLimitRows } = await createAdminClient().rpc("cleanup_rate_limits");
  return NextResponse.json({ ...(await anonymizeDueAccounts()), rateLimitRows });
}

export const maxDuration = 60;
