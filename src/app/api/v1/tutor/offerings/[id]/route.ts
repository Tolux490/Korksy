import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { offeringUpdateSchema } from "@/lib/tutor-forms";

/**
 * PUT /api/v1/tutor/offerings/<id> — zmiana poziomów, form zajęć, cen i rabatów (przedmiot zostaje).
 * Zarezerwowane lekcje i kupione pakiety mają cenę zapisaną przy zakupie, więc zmiana ich nie dotyczy.
 */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/v1/tutor/offerings/[id]">) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return apiError(404, "not_found", "Nie znaleziono przedmiotu.");
  const parsed = offeringUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "invalid_body", parsed.error.issues[0]?.message ?? "Sprawdź pola.");
  const o = parsed.data;
  const { data, error } = await auth.supabase
    .from("tutor_offerings")
    .update({
      levels: o.levels,
      modes: o.modes,
      price_45: o.price45,
      price_60: o.price60,
      price_90: o.price90,
      package4_discount_pct: o.package4,
      package8_discount_pct: o.package8,
    })
    .eq("id", id.data)
    .eq("tutor_id", auth.user.id)
    .select("id");
  if (error) return apiError(422, "rejected", "Nie udało się zapisać zmian.");
  if (!data?.length) return apiError(404, "not_found", "Nie znaleziono przedmiotu.");
  return apiJson({ message: "Zapisano zmiany." });
}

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
