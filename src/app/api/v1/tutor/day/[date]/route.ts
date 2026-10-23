import type { NextRequest } from "next/server";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { getDayPlan, isPlanDate } from "@/lib/day-plan";

/** GET /api/v1/tutor/day/2026-10-23 — plan dnia korepetytora (ten sam co /tutor/kalendarz/dzien/…). */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/tutor/day/[date]">) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const { date } = await ctx.params;
  if (!isPlanDate(date)) return apiError(400, "invalid_date", "Niepoprawna data.");
  return apiJson(await getDayPlan(auth.supabase, auth.user.id, date, Date.now()));
}
