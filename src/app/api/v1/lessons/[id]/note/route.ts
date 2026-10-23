import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

const schema = z.object({
  topic: text(200),
  wentWell: text(2000),
  toImprove: text(2000),
  homework: text(2000),
  progress: z.number().int().min(1).max(5).nullish(),
  privateNote: text(4000),
});

/** PUT /api/v1/lessons/<id>/note — notatka po lekcji (jak na stronie; RLS: tylko korepetytor tej lekcji). */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/v1/lessons/[id]/note">) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const lessonId = z.uuid().parse((await ctx.params).id);

  const { error } = await auth.supabase.from("lesson_notes").upsert(
    {
      lesson_id: lessonId,
      topic: body.topic,
      went_well: body.wentWell,
      to_improve: body.toImprove,
      homework: body.homework,
      progress: body.progress ?? null,
    },
    { onConflict: "lesson_id" },
  );
  if (error) return apiError(422, "rejected", "Nie udało się zapisać notatki.");

  if (body.privateNote) {
    await auth.supabase
      .from("lesson_private_notes")
      .upsert({ lesson_id: lessonId, tutor_id: auth.user.id, body: body.privateNote }, { onConflict: "lesson_id" });
  } else {
    await auth.supabase.from("lesson_private_notes").delete().eq("lesson_id", lessonId);
  }
  return apiJson({ message: "Notatka zapisana. Rodzic dostanie powiadomienie." });
}
