import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiResult, isResponse } from "@/lib/api";
import { decideReschedule, requestReschedule } from "@/lib/booking/lesson-actions";
import { asCurrentUser } from "@/lib/mobile";

const requestSchema = z.object({
  newStart: z.iso.datetime({ offset: true, error: "Wybierz nowy termin." }),
  message: z.string().trim().max(500).default(""),
});

/** POST /api/v1/lessons/<id>/reschedule {newStart, message} — płacący prosi o nowy termin (korepetytor akceptuje). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/lessons/[id]/reschedule">) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, requestSchema);
  if (isResponse(body)) return body;
  return apiResult(await requestReschedule(asCurrentUser(auth.user), z.uuid().parse((await ctx.params).id), body.newStart, body.message));
}

const decisionSchema = z.object({ requestId: z.uuid(), accept: z.boolean() });

/** PUT /api/v1/lessons/<id>/reschedule {requestId, accept} — korepetytor przyjmuje albo odrzuca nowy termin. */
export async function PUT(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, decisionSchema);
  if (isResponse(body)) return body;
  return apiResult(await decideReschedule(asCurrentUser(auth.user), body.requestId, body.accept));
}
