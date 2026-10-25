import "server-only";
import { ATTACHMENT_BUCKET, type ChatAttachment } from "@/lib/chat";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Usunięcie konta (RODO art. 17): prośba blokuje logowanie od razu, a po okresie karencji
 * (settings.account_deletion_grace_days) cron anonimizuje dane i usuwa pliki.
 * Lekcje, płatności i saldo zostają bez danych osobowych (obowiązek księgowy).
 */

export const DELETION_BLOCKERS: Record<string, string> = {
  upcoming_lessons: "Masz zaplanowane lekcje. Odwołaj je albo poczekaj, aż się odbędą.",
  unsettled_lessons: "Część lekcji czeka na rozliczenie albo decyzję w sporze. Spróbuj ponownie po ich zamknięciu.",
  wallet_balance: "Masz środki na saldzie. Wypłać je w zakładce Płatności.",
  active_packages: "Masz aktywny pakiet lekcji. Wykorzystaj go albo napisz do nas w sprawie zwrotu.",
  active_subscription: "Masz aktywny plan Pro. Najpierw go anuluj.",
};

const BAN = "876000h";

export async function deletionBlockers(userId: string): Promise<string[]> {
  const { data } = await createAdminClient().rpc("account_deletion_blockers", { p_user_id: userId });
  return data ?? [];
}

/** Prośba użytkownika. Zwraca listę przeszkód (pusta = konto zablokowane i czeka na anonimizację). */
export async function requestAccountDeletion(userId: string): Promise<{ ok: true } | { ok: false; blockers: string[] }> {
  const db = createAdminClient();
  const { data: ids, error } = await db.rpc("request_account_deletion", { p_user_id: userId });
  if (error) {
    const match = error.message.match(/deletion_blocked:([\w,]+)/);
    return { ok: false, blockers: match ? match[1].split(",") : ["unknown"] };
  }
  // konto rodzica i konta jego dzieci: bez logowania i bez powiadomień od teraz
  await Promise.all((ids ?? []).map((id) => db.auth.admin.updateUserById(id, { ban_duration: BAN })));
  if (ids?.length) {
    await Promise.all([
      db.from("push_tokens").delete().in("user_id", ids),
      // listy prywatne użytkownika (blokady innych wobec niego zostają, żeby nie mógł pisać po powrocie)
      db.from("favorite_tutors").delete().in("user_id", ids),
      db.from("user_blocks").delete().in("blocker_id", ids),
      db.from("profiles").update({ interest_subject_ids: [] }).in("id", ids),
      // stały pokój korepetytora (np. osobisty link Zoom) nie zostaje w bazie
      db.from("tutors").update({ meeting_link: null }).in("id", ids),
    ]);
  }
  return { ok: true };
}

/** Przywrócenie w okresie karencji (admin). */
export async function cancelAccountDeletion(userId: string): Promise<boolean> {
  const db = createAdminClient();
  const { data: ids, error } = await db.rpc("cancel_account_deletion", { p_user_id: userId });
  if (error) return false;
  const { data: suspended } = await db.from("profiles").select("id").in("id", ids ?? []).eq("is_suspended", true);
  const keepBanned = new Set((suspended ?? []).map((p) => p.id));
  await Promise.all(
    (ids ?? []).filter((id) => !keepBanned.has(id)).map((id) => db.auth.admin.updateUserById(id, { ban_duration: "none" })),
  );
  return true;
}

async function removeFolder(bucket: string, folder: string) {
  const db = createAdminClient();
  const { data } = await db.storage.from(bucket).list(folder, { limit: 1000 });
  const paths = (data ?? []).map((f) => `${folder}/${f.name}`);
  if (paths.length) await db.storage.from(bucket).remove(paths);
}

/** Cron (raz dziennie): konta po okresie karencji. */
export async function anonymizeDueAccounts(): Promise<{ anonymized: number; failed: number }> {
  const db = createAdminClient();
  const { data: due } = await db.rpc("accounts_due_for_anonymization");
  let anonymized = 0;
  let failed = 0;
  for (const userId of due ?? []) {
    try {
      // pliki zbieramy przed anonimizacją (potem ścieżki znikają z bazy)
      const { data: kids } = await db.from("students").select("user_id").eq("parent_id", userId).not("user_id", "is", null);
      const senders = [userId, ...(kids ?? []).map((k) => k.user_id!)];
      const { data: sent } = await db.from("messages").select("attachments").in("sender_id", senders);
      const attachmentPaths = (sent ?? []).flatMap((m) => (Array.isArray(m.attachments) ? (m.attachments as unknown as ChatAttachment[]) : []).map((a) => a.path));

      const { data: ids, error } = await db.rpc("anonymize_account", { p_user_id: userId });
      if (error) throw new Error(error.message);

      if (attachmentPaths.length) await db.storage.from(ATTACHMENT_BUCKET).remove(attachmentPaths);
      await removeFolder("tutor-photos", userId);
      await removeFolder("verification-docs", userId);
      // Auth: miękkie usunięcie (e-mail i dane logowania znikają, wiersz zostaje dla kluczy obcych)
      for (const id of ids ?? []) await db.auth.admin.deleteUser(id, true);
      anonymized++;
    } catch (e) {
      console.error("anonymize", userId, e);
      failed++;
    }
  }
  return { anonymized, failed };
}
