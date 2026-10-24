import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";

const schema = z.object({ saved: z.boolean() });

/** PUT /api/v1/favorites/<slug> {saved} — serduszko: dodaj / usuń korepetytora z ulubionych (RLS: tylko własna lista). */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/v1/favorites/[slug]">) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const { data: tutor } = await auth.supabase.from("public_tutors").select("id").eq("slug", (await ctx.params).slug).maybeSingle();
  if (!tutor?.id) return apiError(404, "not_found", "Nie znaleziono korepetytora.");

  const { error } = body.saved
    ? await auth.supabase.from("favorite_tutors").upsert({ user_id: auth.user.id, tutor_id: tutor.id }, { onConflict: "user_id,tutor_id", ignoreDuplicates: true })
    : await auth.supabase.from("favorite_tutors").delete().eq("user_id", auth.user.id).eq("tutor_id", tutor.id);
  if (error) return apiError(422, "rejected", "Nie udało się zapisać.");
  return apiJson({ message: body.saved ? "Dodano do ulubionych." : "Usunięto z ulubionych.", saved: body.saved });
}
