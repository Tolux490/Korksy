import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { startLessonConversation } from "@/lib/chat";
import { asCurrentUser } from "@/lib/mobile";

/** POST /api/v1/lessons/<id>/conversation — rozmowa korepetytor ↔ płacący z lekcji (tworzy, jeśli nie ma). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/lessons/[id]/conversation">) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const result = await startLessonConversation(asCurrentUser(auth.user), z.uuid().parse((await ctx.params).id));
  return result.ok ? apiJson({ conversationId: result.value }) : apiError(422, "rejected", result.error);
}
