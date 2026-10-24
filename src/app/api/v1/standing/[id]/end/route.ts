import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { endStanding } from "@/lib/standing";

/** POST /api/v1/standing/<id>/end — koniec stałego terminu albo odrzucenie / wycofanie propozycji. Opłacone lekcje zostają. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/standing/[id]/end">) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return apiError(404, "not_found", "Nie znaleziono stałego terminu.");
  const result = await endStanding(auth.user.id, id.data);
  if (!result.ok) return apiError(422, "rejected", result.error);
  return apiJson({ message: "Zakończono. Nieopłacone lekcje zniknęły z kalendarza, opłacone zostały." });
}
