import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";
import type { StudentItem } from "@/lib/api-types";
import { levelLabel } from "@/lib/levels";

/** GET /api/v1/students — dzieci rodzica albo własny profil ucznia 18+ (dla kogo rezerwujemy). */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const { data } = await auth.supabase.from("students").select("id, first_name, level").eq("parent_id", auth.user.id).order("created_at");
  return apiJson((data ?? []).map((s): StudentItem => ({ id: s.id, firstName: s.first_name, level: levelLabel(s.level) })));
}
