import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { BRAND_NAME } from "@/lib/brand";
import type { Json } from "@/lib/database.types";
import { maskContactInfo } from "@/lib/contact-info";
import { parsePrefs, wants } from "@/lib/notifications/categories";
import { sendPush } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";

export const MESSAGE_MAX_LENGTH = 4000;

export interface ChatAttachment {
  path: string;
  name: string;
  size: number;
  type: string;
}

export interface ChatMessage {
  id: string;
  sender_id: string;
  body: string;
  is_masked: boolean;
  created_at: string;
  attachments: ChatAttachment[];
}

/** Kolumny wiadomości dla wątku czatu. */
export const MESSAGE_COLUMNS = "id, sender_id, body, is_masked, created_at, attachments";

export function toChatMessage(row: Omit<ChatMessage, "attachments"> & { attachments: Json }): ChatMessage {
  return { ...row, attachments: Array.isArray(row.attachments) ? (row.attachments as unknown as ChatAttachment[]) : [] };
}

// Załączniki: prywatny bucket, wgrywanie przez podpisany link wydany uczestnikowi rozmowy.
export const ATTACHMENT_BUCKET = "chat-attachments";
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export const ATTACHMENT_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "text/plain": "txt",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};
/** Treść wiadomości, gdy wysłano sam plik (kolumna body nie może być pusta). */
export const ATTACHMENT_ONLY_BODY = "Załącznik";

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** Rozmowa rodzic/uczeń 18+ ↔ korepetytor (jedna na parę). Pisze płacący, nie konto dziecka (SPEC: "Małoletni"). */
export async function startConversation(user: CurrentUser, tutorId: string): Promise<Result<string>> {
  const { data, error } = await createAdminClient().rpc("get_or_create_conversation", {
    p_tutor_id: tutorId,
    p_payer_id: user.id,
  });
  if (error) {
    return {
      ok: false,
      error: error.message.includes("payer_not_allowed")
        ? "Pisać do korepetytorów może konto rodzica lub ucznia 18+."
        : "Ten korepetytor nie przyjmuje teraz wiadomości.",
    };
  }
  return { ok: true, value: data as string };
}

/** Rozmowa pary z konkretnej lekcji; pisać może tylko korepetytor tej lekcji albo jej płacący. */
export async function startLessonConversation(user: CurrentUser, lessonId: string): Promise<Result<string>> {
  const db = createAdminClient();
  const { data: lesson } = await db.from("lessons").select("tutor_id, student:students(parent_id)").eq("id", lessonId).maybeSingle();
  const payerId = lesson?.student?.parent_id;
  if (!lesson || !payerId || ![lesson.tutor_id, payerId].includes(user.id)) return { ok: false, error: "Nie znaleziono lekcji." };
  const { data, error } = await db.rpc("get_or_create_conversation", { p_tutor_id: lesson.tutor_id, p_payer_id: payerId });
  if (error) return { ok: false, error: "Nie można teraz otworzyć rozmowy." };
  return { ok: true, value: data as string };
}

/**
 * Wiadomość zapisuje serwer: przed pierwszą opłaconą lekcją pary dane kontaktowe są
 * zastępowane znacznikiem, a wiadomość dostaje flagę is_masked dla admina (SPEC.md "Ochrona").
 */
export async function sendMessage(
  user: CurrentUser,
  conversationId: string,
  body: string,
  attachments: ChatAttachment[] = [],
): Promise<Result<{ masked: boolean; message: ChatMessage | null }>> {
  const text = body.trim() || (attachments.length ? ATTACHMENT_ONLY_BODY : "");
  if (!text) return { ok: false, error: "Wiadomość jest pusta." };
  if (text.length > MESSAGE_MAX_LENGTH) return { ok: false, error: "Wiadomość jest za długa." };

  const db = createAdminClient();
  const { data: conv } = await db
    .from("conversations")
    .select("tutor_id, parent_id, contact_unlocked")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conv || ![conv.tutor_id, conv.parent_id].includes(user.id)) return { ok: false, error: "Nie znaleziono rozmowy." };
  if (attachments.length && !conv.contact_unlocked) return { ok: false, error: "Pliki można wysyłać po pierwszej opłaconej lekcji." };

  const { text: finalText, masked } = conv.contact_unlocked ? { text, masked: false } : maskContactInfo(text);
  const { data: id, error } = await db.rpc("post_message", {
    p_conversation_id: conversationId,
    p_sender_id: user.id,
    p_body: finalText,
    p_masked: masked,
    p_attachments: attachments as unknown as Json,
  });
  if (error) {
    if (error.message.includes("conversation_closed")) return { ok: false, error: `Ta rozmowa została zamknięta przez zespół ${BRAND_NAME}. Nie można w niej już pisać.` };
    return { ok: false, error: error.message.includes("blocked") ? "Nie możesz pisać w tej rozmowie." : "Nie udało się wysłać wiadomości." };
  }
  const { data: message } = await db.from("messages").select(MESSAGE_COLUMNS).eq("id", id!).maybeSingle();
  // push do drugiej strony od razu (e-mail o nowej wiadomości idzie z kolejki powiadomień)
  const recipient = user.id === conv.tutor_id ? conv.parent_id : conv.tutor_id;
  const { data: recipientProfile } = await db.from("profiles").select("notification_prefs").eq("id", recipient).maybeSingle();
  if (wants(parsePrefs(recipientProfile?.notification_prefs), "new_message", "push")) {
    await sendPush([recipient], {
      title: user.fullName.split(" ")[0] || "Nowa wiadomość",
      body: finalText,
      path: `/rozmowa/${conversationId}`,
    });
  }
  return { ok: true, value: { masked, message: message ? toChatMessage(message) : null } };
}

/** Podpisany link do wgrania jednego pliku do folderu rozmowy (jednorazowy, ważny 2 godziny). */
export async function prepareAttachmentUpload(
  user: CurrentUser,
  conversationId: string,
  file: { name: string; size: number; type: string },
): Promise<Result<{ path: string; token: string }>> {
  const ext = ATTACHMENT_TYPES[file.type];
  if (!ext) return { ok: false, error: "Można wysłać PDF, zdjęcie (JPG, PNG, WEBP, HEIC), DOCX albo TXT." };
  if (file.size <= 0 || file.size > ATTACHMENT_MAX_BYTES) return { ok: false, error: "Plik może mieć najwyżej 10 MB." };

  const db = createAdminClient();
  const { data: conv } = await db.from("conversations").select("tutor_id, parent_id, contact_unlocked").eq("id", conversationId).maybeSingle();
  if (!conv || ![conv.tutor_id, conv.parent_id].includes(user.id)) return { ok: false, error: "Nie znaleziono rozmowy." };
  if (!conv.contact_unlocked) return { ok: false, error: "Pliki można wysyłać po pierwszej opłaconej lekcji." };

  const { data, error } = await db.storage.from(ATTACHMENT_BUCKET).createSignedUploadUrl(`${conversationId}/${crypto.randomUUID()}.${ext}`);
  if (error || !data) return { ok: false, error: "Nie udało się przygotować wysyłki pliku." };
  return { ok: true, value: { path: data.path, token: data.token } };
}

export async function markConversationRead(user: CurrentUser, conversationId: string) {
  await createAdminClient().rpc("mark_conversation_read", { p_conversation_id: conversationId, p_user_id: user.id });
}

export async function reportMessage(user: CurrentUser, messageId: string): Promise<Result<null>> {
  const { error } = await createAdminClient().rpc("report_message", { p_message_id: messageId, p_user_id: user.id });
  return error ? { ok: false, error: "Nie można zgłosić tej wiadomości." } : { ok: true, value: null };
}
