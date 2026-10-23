import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { maskContactInfo } from "@/lib/contact-info";
import { createAdminClient } from "@/lib/supabase/admin";

export const MESSAGE_MAX_LENGTH = 4000;

export interface ChatMessage {
  id: string;
  sender_id: string;
  body: string;
  is_masked: boolean;
  created_at: string;
}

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
export async function sendMessage(user: CurrentUser, conversationId: string, body: string): Promise<Result<{ masked: boolean; message: ChatMessage | null }>> {
  const text = body.trim();
  if (!text) return { ok: false, error: "Wiadomość jest pusta." };
  if (text.length > MESSAGE_MAX_LENGTH) return { ok: false, error: "Wiadomość jest za długa." };

  const db = createAdminClient();
  const { data: conv } = await db
    .from("conversations")
    .select("tutor_id, parent_id, contact_unlocked")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conv || ![conv.tutor_id, conv.parent_id].includes(user.id)) return { ok: false, error: "Nie znaleziono rozmowy." };

  const { text: finalText, masked } = conv.contact_unlocked ? { text, masked: false } : maskContactInfo(text);
  const { data: id, error } = await db.rpc("post_message", {
    p_conversation_id: conversationId,
    p_sender_id: user.id,
    p_body: finalText,
    p_masked: masked,
  });
  if (error) return { ok: false, error: "Nie udało się wysłać wiadomości." };
  const { data: message } = await db.from("messages").select("id, sender_id, body, is_masked, created_at").eq("id", id!).maybeSingle();
  return { ok: true, value: { masked, message } };
}

export async function markConversationRead(user: CurrentUser, conversationId: string) {
  await createAdminClient().rpc("mark_conversation_read", { p_conversation_id: conversationId, p_user_id: user.id });
}

export async function reportMessage(user: CurrentUser, messageId: string): Promise<Result<null>> {
  const { error } = await createAdminClient().rpc("report_message", { p_message_id: messageId, p_user_id: user.id });
  return error ? { ok: false, error: "Nie można zgłosić tej wiadomości." } : { ok: true, value: null };
}
