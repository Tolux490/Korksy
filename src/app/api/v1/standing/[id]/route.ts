import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { updateStanding } from "@/lib/standing";

const schema = z.object({
  weekday: z.number().int().min(1).max(7),
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Podaj godzinę, np. 17:00." }),
  /** od tego dnia obowiązuje nowy termin (RRRR-MM-DD) */
  from: z.iso.date(),
});

/** PUT /api/v1/standing/<id> — zmiana dnia / godziny od wybranej daty (korepetytor albo rodzic; druga strona dostaje powiadomienie). */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/v1/standing/[id]">) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return apiError(404, "not_found", "Nie znaleziono stałego terminu.");
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const result = await updateStanding(auth.user.id, id.data, body.weekday, body.start, body.from);
  if (!result.ok) return apiError(422, "rejected", result.error);
  return apiJson({ message: "Zmieniono termin. Nieopłacone lekcje przenieśliśmy, opłacone zostały bez zmian." });
}
