import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiJson, isResponse } from "@/lib/api";
import type { NotificationsData } from "@/lib/api-types";
import { notificationFeed } from "@/lib/notifications/feed";

/** GET /api/v1/notifications — ostatnie powiadomienia (dzwonek w aplikacji) i liczba nieprzeczytanych. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  return apiJson<NotificationsData>(await notificationFeed(auth.supabase, auth.user));
}

const readSchema = z.object({ ids: z.array(z.uuid()).max(100).optional() });

/** POST /api/v1/notifications {ids?} — oznacz jako przeczytane (bez ids: wszystkie). Grant kolumnowy: tylko read_at. */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, readSchema);
  if (isResponse(body)) return body;
  let query = auth.supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", auth.user.id).is("read_at", null);
  if (body.ids?.length) query = query.in("id", body.ids);
  await query;
  return apiJson({ message: "Przeczytane." });
}
