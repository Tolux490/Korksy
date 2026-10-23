import { type NextRequest, NextResponse } from "next/server";
import { expirePackages } from "@/lib/booking/billing-jobs";
import { authorizedCron } from "@/lib/cron";

/** POST /api/cron/expire-packages — wymaga Stripe, więc endpoint aplikacji (harmonogram pg_cron → pg_net w M8). */
export async function POST(request: NextRequest) {
  if (!authorizedCron(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await expirePackages());
}
