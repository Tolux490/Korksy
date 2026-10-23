import type { NextRequest } from "next/server";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { buildDataExport, exportFileName } from "@/lib/data-export";
import { allow, TOO_MANY } from "@/lib/rate-limit";

/** GET /api/v1/me/export — kopia danych (RODO), ta sama co "Pobierz moje dane" na stronie. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  if (!(await allow("dataExport", auth.user.id))) return apiError(429, "rate_limited", TOO_MANY);
  return apiJson({ fileName: exportFileName(), data: await buildDataExport(auth.supabase, auth.user) });
}
