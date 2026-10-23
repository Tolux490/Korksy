import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiJson, isResponse } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  token: z.string().regex(/^(Exponent|Expo)PushToken\[[\w-]+\]$/, { error: "Niepoprawny token powiadomień." }),
  platform: z.enum(["ios", "android"]),
});

/** POST /api/v1/push-tokens — telefon zgłasza token Expo po zalogowaniu (przypisany do tego konta). */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  // token przenosi się na nowe konto, gdy na telefonie zaloguje się ktoś inny
  await createAdminClient()
    .from("push_tokens")
    .upsert({ token: body.token, user_id: auth.user.id, platform: body.platform, last_seen_at: new Date().toISOString() }, { onConflict: "token" });
  return apiJson({ message: "ok" });
}

/** DELETE /api/v1/push-tokens — wylogowanie: ten telefon przestaje dostawać powiadomienia tego konta. */
export async function DELETE(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema.pick({ token: true }));
  if (isResponse(body)) return body;
  await createAdminClient().from("push_tokens").delete().eq("token", body.token).eq("user_id", auth.user.id);
  return apiJson({ message: "ok" });
}
