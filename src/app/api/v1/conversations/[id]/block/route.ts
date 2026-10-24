import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";

const schema = z.object({ blocked: z.boolean() });

/**
 * POST /api/v1/conversations/<id>/block {blocked} — zablokuj / odblokuj drugą osobę z rozmowy.
 * Zablokowana para nie może do siebie pisać (sprawdza post_message). RLS: tylko własne blokady,
 * tylko wobec kogoś, z kim jest rozmowa.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/conversations/[id]/block">) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return apiError(404, "not_found", "Nie znaleziono rozmowy.");
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;

  const { data: conv } = await auth.supabase.from("conversations").select("tutor_id, parent_id").eq("id", id.data).maybeSingle();
  if (!conv) return apiError(404, "not_found", "Nie znaleziono rozmowy.");
  const partnerId = auth.user.id === conv.tutor_id ? conv.parent_id : conv.tutor_id;

  const { error } = body.blocked
    ? await auth.supabase.from("user_blocks").upsert({ blocker_id: auth.user.id, blocked_id: partnerId }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true })
    : await auth.supabase.from("user_blocks").delete().eq("blocker_id", auth.user.id).eq("blocked_id", partnerId);
  if (error) return apiError(422, "rejected", "Nie udało się zapisać. Spróbuj ponownie.");
  return apiJson({
    message: body.blocked ? "Zablokowano. Ta osoba nie może już do Ciebie pisać." : "Odblokowano. Możecie znowu pisać.",
  });
}
