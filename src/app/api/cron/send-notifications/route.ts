import { type NextRequest, NextResponse } from "next/server";
import { authorizedCron } from "@/lib/cron";
import { sendDueNotifications } from "@/lib/notifications/send";

/** POST /api/cron/send-notifications — kolejka e-maili (co 10 min; harmonogram pg_cron → pg_net w M8). */
export async function POST(request: NextRequest) {
  if (!authorizedCron(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await sendDueNotifications());
}
