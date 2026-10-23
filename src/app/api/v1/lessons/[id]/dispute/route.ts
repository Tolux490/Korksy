import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiResult, isResponse } from "@/lib/api";
import { openDispute } from "@/lib/booking/lesson-actions";
import { asCurrentUser } from "@/lib/mobile";

const schema = z.object({
  reason: z.enum(["tutor_no_show", "lesson_quality", "technical", "other"], { error: "Wybierz powód." }),
  description: z.string().trim().min(10, { error: "Opisz krótko, co się stało (min. 10 znaków)." }).max(2000),
});

/** POST /api/v1/lessons/<id>/dispute — zgłoszenie problemu w ciągu 48 h (wstrzymuje wypłatę, decyduje admin). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/lessons/[id]/dispute">) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  return apiResult(await openDispute(asCurrentUser(auth.user), z.uuid().parse((await ctx.params).id), body.reason, body.description));
}
