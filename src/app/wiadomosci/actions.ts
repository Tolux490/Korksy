"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { type ChatMessage, markConversationRead, reportMessage, sendMessage, startConversation, startLessonConversation } from "@/lib/chat";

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
  const result = await sendMessage(user, conversationId, String(formData.get("body") ?? ""));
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
    .select("id, sender_id, body, is_masked, created_at")
    .eq("conversation_id", z.uuid().parse(conversationId))
    .gt("created_at", z.string().parse(after))
    .order("created_at")
    .limit(100);
  return data ?? [];
}

export async function readConversation(conversationId: string) {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  await markConversationRead(user, z.uuid().parse(conversationId));
}

export async function flagMessage(messageId: string): Promise<FormState> {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  const result = await reportMessage(user, z.uuid().parse(messageId));
  return result.ok ? { message: "Dziękujemy. Sprawdzimy tę wiadomość." } : { error: result.error };
}
