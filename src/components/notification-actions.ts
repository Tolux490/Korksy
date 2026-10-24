"use server";

import { requireRole } from "@/lib/auth";
import { USER_ROLES } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

/** Otwarcie dzwonka: wszystkie powiadomienia przeczytane (grant kolumnowy: tylko read_at, RLS: własne). */
export async function markNotificationsRead() {
  const user = await requireRole(USER_ROLES);
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
}
