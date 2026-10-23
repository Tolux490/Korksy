"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  type ChatAttachment,
  type ChatMessage,
  markConversationRead,
  MESSAGE_COLUMNS,
  prepareAttachmentUpload,
  reportMessage,
  sendMessage,
  startConversation,
  startLessonConversation,
  toChatMessage,
} from "@/lib/chat";
import { allow, allowAll, TOO_MANY } from "@/lib/rate-limit";

const attachmentsSchema = z
  .array(
    z.object({
      path: z.string().min(1).max(300),
      name: z.string().trim().min(1).max(200),
      size: z.number().int().positive(),
      type: z.string().max(120),
    }),
  )
  .max(3);

/** "Napisz wiadomość" z profilu korepetytora. */
export async function openConversation(formData: FormData) {
  const user = await requireRole(["parent", "adult_student"]);
  const tutorId = z.uuid().parse(formData.get("tutorId"));
  const result = await startConversation(user, tutorId);
  redirect(result.ok ? `/wiadomosci/${result.value}` : "/wiadomosci?blad=1");
}

/** "Napisz" ze strony lekcji — w obie strony: płacący → korepetytor i korepetytor → płacący. */
export async function openLessonConversation(formData: FormData) {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  const lessonId = z.uuid().parse(formData.get("lessonId"));
  const result = await startLessonConversation(user, lessonId);
  redirect(result.ok ? `/wiadomosci/${result.value}` : "/wiadomosci?blad=1");
}

export type ChatFormState = FormState & { sent?: ChatMessage };

export async function postMessage(_prev: ChatFormState, formData: FormData): Promise<ChatFormState> {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  const conversationId = z.uuid().parse(formData.get("conversationId"));
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("attachments") || "[]"));
  } catch {
    raw = null;
  }
  const attachments = attachmentsSchema.safeParse(raw);
  if (!attachments.success) return { error: "Nie udało się dołączyć pliku." };
  if (!(await allowAll([["message", user.id], ["messageDaily", user.id]]))) return { error: TOO_MANY };
  const result = await sendMessage(user, conversationId, String(formData.get("body") ?? ""), attachments.data as ChatAttachment[]);
  if (!result.ok) return { error: result.error };
  return {
    sent: result.value.message ?? undefined,
    message: result.value.masked ? "Ukryliśmy dane kontaktowe. Pokażemy je po pierwszej opłaconej lekcji." : undefined,
  };
}

/** Zapas, gdy Realtime nie działa (np. sieć blokuje WebSocket): wiadomości nowsze niż ostatnia znana. */
export async function fetchNewMessages(conversationId: string, after: string): Promise<ChatMessage[]> {
  await requireRole(["parent", "adult_student", "tutor"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("conversation_id", z.uuid().parse(conversationId))
    .gt("created_at", z.string().parse(after))
    .order("created_at")
    .limit(100);
  return (data ?? []).map(toChatMessage);
}

/** Krok 1 wysyłki pliku: podpisany link do wgrania (plik idzie z przeglądarki prosto do Storage). */
export async function startAttachmentUpload(
  conversationId: string,
  file: { name: string; size: number; type: string },
): Promise<{ path: string; token: string } | { error: string }> {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  if (!(await allow("attachment", user.id))) return { error: TOO_MANY };
  const result = await prepareAttachmentUpload(user, z.uuid().parse(conversationId), file);
  return result.ok ? result.value : { error: result.error };
}

export async function readConversation(conversationId: string) {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  await markConversationRead(user, z.uuid().parse(conversationId));
}

export async function flagMessage(messageId: string): Promise<FormState> {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  if (!(await allow("report", user.id))) return { error: TOO_MANY };
  const result = await reportMessage(user, z.uuid().parse(messageId));
  return result.ok ? { message: "Dziękujemy. Sprawdzimy tę wiadomość." } : { error: result.error };
}
