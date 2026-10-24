import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { skipStandingLesson } from "@/lib/standing";

const schema = z.object({ lessonId: z.uuid() });

/** POST /api/v1/standing/<id>/skip {lessonId} — opuszczenie jednego tygodnia (nieopłacona lekcja). */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const result = await skipStandingLesson(auth.user.id, body.lessonId);
  if (!result.ok) return apiError(422, "rejected", result.error);
  return apiJson({ message: "Ten tydzień jest wolny. Kolejne lekcje bez zmian." });
}
