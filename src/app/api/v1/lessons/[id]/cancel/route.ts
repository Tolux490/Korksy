import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiResult, isResponse } from "@/lib/api";
import { cancelLesson } from "@/lib/booking/lesson-actions";
import { asCurrentUser } from "@/lib/mobile";
import { allow, TOO_MANY } from "@/lib/rate-limit";

const schema = z.object({ refundTo: z.enum(["wallet", "card"]).default("wallet") });

/** POST /api/v1/lessons/<id>/cancel — odwołanie przez korepetytora albo płacącego (te same zasady co na stronie). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/lessons/[id]/cancel">) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  if (!(await allow("booking", auth.user.id))) return apiResult({ ok: false, error: TOO_MANY });
  const { id } = await ctx.params;
  const by = auth.user.role === "tutor" ? "tutor" : "student";
  return apiResult(await cancelLesson(asCurrentUser(auth.user), z.uuid().parse(id), by, body.refundTo));
}
