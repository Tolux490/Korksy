import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";

/** GET /api/v1/me — kim jest zalogowany użytkownik (aplikacja dobiera po tym zakładki). */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, undefined, { allowIncompleteSignup: true });
  if (!("user" in auth)) return auth;
  return apiJson(auth.user);
}
