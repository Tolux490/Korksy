import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiResult, isResponse } from "@/lib/api";
import { markLessonOutcome } from "@/lib/booking/lesson-actions";
import { asCurrentUser } from "@/lib/mobile";

const schema = z.object({ outcome: z.enum(["attended", "student_no_show"], { error: "Wybierz, czy lekcja się odbyła." }) });

/** POST /api/v1/lessons/<id>/outcome — korepetytor: lekcja odbyta albo uczeń nie przyszedł. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/lessons/[id]/outcome">) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const { id } = await ctx.params;
  return apiResult(await markLessonOutcome(asCurrentUser(auth.user), z.uuid().parse(id), body.outcome));
}
