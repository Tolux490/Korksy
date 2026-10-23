import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Powiadomienia push przez usługę Expo (aplikacja mobilna). Tokeny w public.push_tokens.
 * Nieaktualne tokeny (DeviceNotRegistered) usuwamy. Błąd wysyłki nie przerywa e-maili ani czatu.
 */
export interface PushMessage {
  title: string;
  body: string;
  /** ścieżka w aplikacji po stuknięciu, np. /lekcja/<id> albo /rozmowa/<id> */
  path?: string;
}

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export async function sendPush(userIds: string[], message: PushMessage): Promise<number> {
  if (userIds.length === 0) return 0;
  const db = createAdminClient();
  const { data: tokens } = await db.from("push_tokens").select("token").in("user_id", userIds);
  if (!tokens?.length) return 0;

  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(
        tokens.map((t) => ({
          to: t.token,
          title: message.title,
          body: message.body.slice(0, 180),
          sound: "default",
          data: message.path ? { path: message.path } : {},
        })),
      ),
    });
    if (!res.ok) {
      console.error("push", res.status, (await res.text()).slice(0, 200));
      return 0;
    }
    const { data } = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
    const dead = (data ?? []).flatMap((ticket, i) => (ticket.details?.error === "DeviceNotRegistered" ? [tokens[i].token] : []));
    if (dead.length) await db.from("push_tokens").delete().in("token", dead);
    return (data ?? []).filter((ticket) => ticket.status === "ok").length;
  } catch (e) {
    console.error("push", e);
    return 0;
  }
}
