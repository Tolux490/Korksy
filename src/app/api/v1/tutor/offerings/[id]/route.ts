import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiJson } from "@/lib/api";

/** DELETE /api/v1/tutor/offerings/<id> — usunięcie przedmiotu z oferty (RLS: tylko własny). */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/v1/tutor/offerings/[id]">) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  await auth.supabase
    .from("tutor_offerings")
    .delete()
    .eq("id", z.uuid().parse((await ctx.params).id))
    .eq("tutor_id", auth.user.id);
  return apiJson({ message: "Usunięto przedmiot." });
}
