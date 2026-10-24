import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { BookingResponse } from "@/lib/api-types";
import { asCurrentUser } from "@/lib/mobile";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { acceptStanding } from "@/lib/standing";

const schema = z.object({
  /** true: karta zapisana i pobierana 72 h przed; false: płacę sam do 24 h przed */
  autoCharge: z.boolean(),
  appReturnUrl: z.string().max(300).optional(),
});

/** POST /api/v1/standing/<id>/accept — rodzic potwierdza stały termin i płaci pierwszą lekcję (Stripe Checkout). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/standing/[id]/accept">) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return apiError(404, "not_found", "Nie znaleziono stałego terminu.");
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  if (!(await allow("booking", auth.user.id))) return apiError(429, "rate_limited", TOO_MANY);
  const result = await acceptStanding(asCurrentUser(auth.user), id.data, body.autoCharge, body.appReturnUrl);
  if (!result.ok) return apiError(422, "rejected", result.error);
  const external = /^https?:\/\//.test(result.redirectTo);
  return apiJson<BookingResponse>({ checkoutUrl: external ? result.redirectTo : null, lessonId: null, bookingId: result.bookingId ?? null });
}
