import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { getLessonDetail } from "@/lib/mobile";

/** GET /api/v1/lessons/<id> — szczegóły lekcji z dozwolonymi akcjami dla oglądającego. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/lessons/[id]">) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "not_found", "Nie znaleziono lekcji.");
  const lesson = await getLessonDetail(auth.supabase, auth.user, id, Date.now());
  return lesson ? apiJson(lesson) : apiError(404, "not_found", "Nie znaleziono lekcji.");
}
