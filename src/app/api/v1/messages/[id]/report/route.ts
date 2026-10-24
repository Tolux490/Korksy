import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { reportMessage } from "@/lib/chat";
import { asCurrentUser } from "@/lib/mobile";
import { allow } from "@/lib/rate-limit";

/** POST /api/v1/messages/<id>/report — zgłoszenie wiadomości do moderacji (jak „zgłoś” na stronie; trafia do panelu admina). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/messages/[id]/report">) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return apiError(404, "not_found", "Nie znaleziono wiadomości.");
  if (!(await allow("report", auth.user.id))) return apiError(429, "rate_limited", "Za dużo zgłoszeń. Spróbuj za chwilę.");
  const result = await reportMessage(asCurrentUser(auth.user), id.data);
  if (!result.ok) return apiError(422, "rejected", result.error);
  return apiJson({ message: "Dziękujemy. Sprawdzimy tę wiadomość w ciągu 24 godzin." });
}
