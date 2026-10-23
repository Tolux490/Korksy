import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { markConversationRead } from "@/lib/chat";
import { asCurrentUser, getConversation } from "@/lib/mobile";

/** GET /api/v1/conversations/<id>?after=<ISO> — wiadomości (całość albo nowsze niż after) i oznaczenie jako przeczytane. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/conversations/[id]">) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const id = (await ctx.params).id;
  if (!z.uuid().safeParse(id).success) return apiError(404, "not_found", "Nie znaleziono rozmowy.");
  const after = request.nextUrl.searchParams.get("after");
  const conversation = await getConversation(auth.supabase, auth.user, id, after && !Number.isNaN(Date.parse(after)) ? after : null);
  if (!conversation) return apiError(404, "not_found", "Nie znaleziono rozmowy.");
  if (conversation.messages.some((m) => !m.mine)) await markConversationRead(asCurrentUser(auth.user), id);
  return apiJson(conversation);
}
