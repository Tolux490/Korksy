import { type NextRequest, NextResponse } from "next/server";
import { releasePayouts } from "@/lib/booking/lesson-actions";
import { authorizedCron } from "@/lib/cron";

/**
 * POST /api/cron/release-payouts — co 15 min (SPEC.md "Wypłata po lekcji").
 * Wymaga Stripe, więc to endpoint aplikacji (pg_cron → pg_net po wdrożeniu, M8);
 * wygasanie blokad i auto-zakończenie lekcji działają w samej bazie (pg_cron).
 */
export async function POST(request: NextRequest) {
  if (!authorizedCron(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await releasePayouts());
}
