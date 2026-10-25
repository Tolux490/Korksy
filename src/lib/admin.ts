import "server-only";
import type { Json } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

/** Wpis do logu audytu (SPEC.md "panel admina": każda ręczna zmiana z komentarzem). */
export async function logAdminAction(entry: {
  actorId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  comment?: string | null;
  details?: Record<string, unknown>;
}) {
  await createAdminClient()
    .from("admin_audit_log")
    .insert({
      actor_id: entry.actorId,
      action: entry.action,
      target_type: entry.targetType,
      target_id: entry.targetId ?? null,
      comment: entry.comment ?? null,
      details: (entry.details ?? {}) as Json,
    });
}

/** E-maile użytkowników (są tylko w auth.users). Prototyp: do 1000 kont na stronę wystarczy. */
export async function emailsById(): Promise<Map<string, { email: string; bannedUntil: string | null; lastSignInAt: string | null }>> {
  const admin = createAdminClient();
  const map = new Map<string, { email: string; bannedUntil: string | null; lastSignInAt: string | null }>();
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data) break;
    for (const u of data.users) {
      map.set(u.id, { email: u.email ?? "", bannedUntil: u.banned_until ?? null, lastSignInAt: u.last_sign_in_at ?? null });
    }
    if (data.users.length < 1000) break;
  }
  return map;
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  lesson_status: "zmiana statusu lekcji",
  verification_approved: "weryfikacja zaakceptowana",
  verification_rejected: "weryfikacja odrzucona",
  verification_needs_changes: "prośba o poprawkę dokumentów",
  document_viewed: "podgląd dokumentu",
  user_suspended: "zawieszenie konta",
  user_unsuspended: "odwieszenie konta",
  role_changed: "zmiana roli",
  password_reset_link: "link do resetu hasła",
  setting_changed: "zmiana ustawienia",
  payment_resolved: "płatność oznaczona jako rozwiązana",
  payment_refunded: "zwrot płatności",
  webhook_replayed: "ponowienie webhooka",
  message_closed: "zgłoszenie wiadomości zamknięte",
  message_removed: "wiadomość usunięta",
  user_warned: "ostrzeżenie dla użytkownika",
  conversation_closed: "rozmowa zamknięta",
  conversation_reopened: "rozmowa otwarta ponownie",
  review_hidden: "opinia ukryta",
  review_restored: "opinia przywrócona",
  review_closed: "zgłoszenie opinii zamknięte",
  dispute_decided: "decyzja w sporze",
  jobs_run: "ręczne uruchomienie zadań",
  account_restored: "przywrócenie usuniętego konta",
};
