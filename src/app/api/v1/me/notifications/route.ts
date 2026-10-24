import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { NotificationSettingsData } from "@/lib/api-types";
import { CATEGORIES, type NotificationPrefs, parsePrefs } from "@/lib/notifications/categories";

function settings(role: string, prefs: NotificationPrefs): NotificationSettingsData {
  return {
    categories: CATEGORIES.filter((c) => (role === "tutor" ? c.forTutor : c.forPayer)).map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      lockedEmail: c.lockedEmail,
      push: prefs[c.id]?.push ?? true,
      email: c.lockedEmail ? true : (prefs[c.id]?.email ?? true),
    })),
  };
}

/** GET /api/v1/me/notifications — co ma przychodzić jako push / e-mail, według kategorii. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const { data } = await auth.supabase.from("profiles").select("notification_prefs").eq("id", auth.user.id).single();
  return apiJson(settings(auth.user.role, parsePrefs(data?.notification_prefs)));
}

const schema = z.object({
  prefs: z.record(z.enum(CATEGORIES.map((c) => c.id) as [string, ...string[]]), z.object({ push: z.boolean().optional(), email: z.boolean().optional() })),
});

/** PUT /api/v1/me/notifications {prefs} — zapis (grant kolumnowy: notification_prefs). */
export async function PUT(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const prefs = parsePrefs(body.prefs);
  const { error } = await auth.supabase.from("profiles").update({ notification_prefs: prefs }).eq("id", auth.user.id);
  if (error) return apiError(422, "rejected", "Nie udało się zapisać ustawień.");
  return apiJson({ message: "Zapisano.", ...settings(auth.user.role, prefs) });
}
