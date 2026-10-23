import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { MESSAGE_MAX_LENGTH, sendMessage } from "@/lib/chat";
import { asCurrentUser, toChatItems } from "@/lib/mobile";
import { allowAll, TOO_MANY } from "@/lib/rate-limit";

const schema = z.object({ body: z.string().trim().min(1, { error: "Wiadomość jest pusta." }).max(MESSAGE_MAX_LENGTH) });

/** POST /api/v1/conversations/<id>/messages — wysyłka z tym samym maskowaniem kontaktów co na stronie. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/conversations/[id]/messages">) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  if (!(await allowAll([["message", auth.user.id], ["messageDaily", auth.user.id]]))) return apiError(429, "rate_limited", TOO_MANY);

  const result = await sendMessage(asCurrentUser(auth.user), z.uuid().parse((await ctx.params).id), body.body);
  if (!result.ok) return apiError(422, "rejected", result.error);
  const [message] = result.value.message ? await toChatItems(auth.user, [result.value.message]) : [];
  return apiJson({
    message: message ?? null,
    notice: result.value.masked ? "Ukryliśmy dane kontaktowe. Pokażemy je po pierwszej opłaconej lekcji." : null,
  });
}
