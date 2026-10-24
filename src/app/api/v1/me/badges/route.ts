import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";
import { listConversations } from "@/lib/mobile";

/**
 * GET /api/v1/me/badges — liczniki do kropek na zakładkach i na ikonie aplikacji:
 * rozmowy z nieprzeczytaną wiadomością i nieprzeczytane powiadomienia (te, które już wyszły).
 */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const noChats = auth.user.role === "admin" || auth.user.role === "student_minor";
  const [conversations, { count }] = await Promise.all([
    noChats ? Promise.resolve([]) : listConversations(auth.supabase, auth.user),
    auth.supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", auth.user.id)
      .is("read_at", null)
      .lte("scheduled_for", new Date().toISOString()),
  ]);
  return apiJson({ messages: conversations.filter((c) => c.unread).length, notifications: count ?? 0 });
}
