import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import type { BookingResponse } from "@/lib/api-types";
import { payLessonNow } from "@/lib/booking/start";
import { asCurrentUser } from "@/lib/mobile";

/** POST /api/v1/lessons/<id>/pay — opłacenie lekcji serii (płatność w przeglądarce, Stripe Checkout). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/lessons/[id]/pay">) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = (await request.json().catch(() => ({}))) as { appReturnUrl?: unknown };
  const result = await payLessonNow(asCurrentUser(auth.user), z.uuid().parse((await ctx.params).id), typeof body.appReturnUrl === "string" ? body.appReturnUrl : undefined);
  if (!result.ok) return apiError(422, "rejected", result.error);
  const external = /^https?:\/\//.test(result.redirectTo);
  return apiJson<BookingResponse>({ checkoutUrl: external ? result.redirectTo : null, lessonId: external ? null : (await ctx.params).id, bookingId: null });
}
