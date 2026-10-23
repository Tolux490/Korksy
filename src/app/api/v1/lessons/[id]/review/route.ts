import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  rating: z.number().int().min(1, { error: "Wybierz ocenę." }).max(5),
  text: z.string().trim().max(2000).default(""),
});

/** POST /api/v1/lessons/<id>/review — opinia płacącego po odbytej lekcji (jak na stronie). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/lessons/[id]/review">) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const { error } = await createAdminClient().rpc("submit_review", {
    p_lesson_id: z.uuid().parse((await ctx.params).id),
    p_author_id: auth.user.id,
    p_rating: body.rating,
    p_text: body.text,
  });
  if (error) {
    if (error.message.includes("reviews_text_no_contact")) return apiError(422, "rejected", "Usuń z opinii dane kontaktowe i linki.");
    if (error.code === "23505") return apiError(422, "rejected", "Ta lekcja ma już Twoją opinię.");
    return apiError(422, "rejected", "Tej lekcji nie można ocenić.");
  }
  return apiJson({ message: "Dziękujemy za opinię!" });
}
