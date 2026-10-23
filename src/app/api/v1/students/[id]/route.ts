import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { LEVEL_VALUES } from "@/lib/levels";

const schema = z.object({
  firstName: z.string().trim().min(1, { error: "Podaj imię." }).max(60),
  level: z.enum(LEVEL_VALUES, { error: "Wybierz poziom." }),
  goals: z.string().trim().max(1000).default(""),
  notes: z.string().trim().max(1000).default(""),
});

/** PUT /api/v1/students/<id> — zmiana poziomu, celów, uwag dziecka (RLS: tylko własne dziecko). */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/v1/students/[id]">) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const { data, error } = await auth.supabase
    .from("students")
    .update({ first_name: body.firstName, level: body.level, goals: body.goals || null, notes: body.notes || null })
    .eq("id", z.uuid().parse((await ctx.params).id))
    .eq("parent_id", auth.user.id)
    .select("id");
  if (error || !data?.length) return apiError(422, "rejected", "Nie udało się zapisać zmian.");
  return apiJson({ message: "Zapisano." });
}

/** DELETE /api/v1/students/<id> — usunięcie profilu dziecka bez historii lekcji (baza nie pozwoli usunąć z historią). */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/v1/students/[id]">) {
  const auth = await apiAuth(request, ["parent"]);
  if (!("user" in auth)) return auth;
  const { data, error } = await auth.supabase
    .from("students")
    .delete()
    .eq("id", z.uuid().parse((await ctx.params).id))
    .eq("parent_id", auth.user.id)
    .select("id");
  if (error || !data?.length) return apiError(422, "rejected", "Tego profilu nie można usunąć, bo ma historię lekcji.");
  return apiJson({ message: "Profil usunięty." });
}
