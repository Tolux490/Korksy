import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { abandonCheckout } from "@/lib/booking/abandon";

/** POST /api/v1/bookings/<id>/abandon — rodzic zamknął płatność w aplikacji bez płacenia: termin wraca od razu (jak /rezerwacja/anulowano). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/bookings/[id]/abandon">) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success) return apiError(404, "not_found", "Nie znaleziono rezerwacji.");
  const result = await abandonCheckout(id.data, auth.user.id);
  if (result === "not_found") return apiError(404, "not_found", "Nie znaleziono rezerwacji.");
  return apiJson({ result, message: result === "paid" ? "Płatność przyjęta." : "Nie pobraliśmy pieniędzy, termin jest znowu wolny." });
}
