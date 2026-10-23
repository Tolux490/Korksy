import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { type ChatAttachment, MESSAGE_MAX_LENGTH, sendMessage } from "@/lib/chat";
import { asCurrentUser, toChatItems } from "@/lib/mobile";
import { allowAll, TOO_MANY } from "@/lib/rate-limit";

const schema = z
  .object({
    body: z.string().trim().max(MESSAGE_MAX_LENGTH).default(""),
    // pliki wgrane wcześniej przez /attachments (serwer i baza sprawdzają, że leżą w folderze tej rozmowy)
    attachments: z
      .array(
        z.object({
          path: z.string().min(1).max(300),
          name: z.string().trim().min(1).max(200),
          size: z.number().int().positive(),
          type: z.string().max(120),
        }),
      )
      .max(3)
      .default([]),
  })
  .refine((m) => m.body.length > 0 || m.attachments.length > 0, { error: "Wiadomość jest pusta." });

/** POST /api/v1/conversations/<id>/messages — wysyłka z tym samym maskowaniem kontaktów co na stronie. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/conversations/[id]/messages">) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  if (!(await allowAll([["message", auth.user.id], ["messageDaily", auth.user.id]]))) return apiError(429, "rate_limited", TOO_MANY);

  const result = await sendMessage(asCurrentUser(auth.user), z.uuid().parse((await ctx.params).id), body.body, body.attachments as ChatAttachment[]);
  if (!result.ok) return apiError(422, "rejected", result.error);
  const [message] = result.value.message ? await toChatItems(auth.user, [result.value.message]) : [];
  return apiJson({
    message: message ?? null,
    notice: result.value.masked ? "Ukryliśmy dane kontaktowe. Pokażemy je po pierwszej opłaconej lekcji." : null,
  });
}
