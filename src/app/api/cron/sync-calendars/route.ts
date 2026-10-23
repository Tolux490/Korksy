import { type NextRequest, NextResponse } from "next/server";
import { syncCalendars } from "@/lib/calendar-sync";
import { authorizedCron } from "@/lib/cron";

/** POST /api/cron/sync-calendars — zajętości z kalendarzy korepetytorów (co 15 min, pg_cron → pg_net). */
export async function POST(request: NextRequest) {
  if (!authorizedCron(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await syncCalendars());
}

export const maxDuration = 60;
