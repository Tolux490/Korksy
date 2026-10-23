import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { payLessonWithWallet } from "@/lib/booking/start";
import { asCurrentUser } from "@/lib/mobile";

/** POST /api/v1/lessons/<id>/pay-wallet — opłacenie lekcji serii z salda (bez karty). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/lessons/[id]/pay-wallet">) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const result = await payLessonWithWallet(asCurrentUser(auth.user), z.uuid().parse((await ctx.params).id));
  return result.ok ? apiJson({ message: "Lekcja opłacona z salda." }) : apiError(422, "rejected", result.error);
}
