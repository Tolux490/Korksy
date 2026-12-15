"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { logAdminAction } from "@/lib/admin";
import { BRAND_NAME } from "@/lib/brand";
import { requireRole } from "@/lib/auth";
import { ATTACHMENT_BUCKET } from "@/lib/chat";
import { createAdminClient } from "@/lib/supabase/admin";
import { suspendUser } from "../uzytkownicy/actions";

const note = (formData: FormData) => String(formData.get("comment") ?? "").trim().slice(0, 1000) || null;

function done(message: string): FormState {
  revalidatePath("/admin/moderacja");
  revalidatePath("/admin", "layout");
  return { message };
}

/** Zgłoszona wiadomość sprawdzona (dalsze kroki — np. zawieszenie — na karcie konta). */
export async function closeMessageReport(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const messageId = z.uuid().parse(formData.get("messageId"));
  await createAdminClient().from("messages").update({ moderated_at: new Date().toISOString() }).eq("id", messageId);
  await logAdminAction({ actorId: admin.id, action: "message_closed", targetType: "message", targetId: messageId, comment: note(formData) });
  return done("Zgłoszenie zamknięte.");
}

/** Wykryte próby podania kontaktu danego nadawcy — oznacz wszystkie jako przejrzane. */
export async function closeMaskedAttempts(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const senderId = z.uuid().parse(formData.get("senderId"));
  await createAdminClient()
    .from("messages")
    .update({ moderated_at: new Date().toISOString() })
    .eq("sender_id", senderId)
    .eq("is_masked", true)
    .is("moderated_at", null);
  await logAdminAction({ actorId: admin.id, action: "message_closed", targetType: "user", targetId: senderId, comment: note(formData) ?? "próby kontaktu przejrzane" });
  return done("Oznaczono jako przejrzane.");
}

const reviewSchema = z.object({ reviewId: z.uuid(), op: z.enum(["hide", "restore", "close"]) });

/** Opinia: ukryj (nie liczy się do średniej), przywróć albo zamknij zgłoszenie bez zmian. */
export async function moderateReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const { reviewId, op } = reviewSchema.parse(Object.fromEntries(formData));
  const comment = note(formData);
  if (op === "hide" && (!comment || comment.length < 5)) return { error: "Podaj powód ukrycia (min. 5 znaków)." };

  const now = new Date().toISOString();
  const update = op === "hide" ? { is_hidden: true, moderated_at: now } : op === "restore" ? { is_hidden: false, moderated_at: now } : { moderated_at: now };
  await createAdminClient().from("reviews").update(update).eq("id", reviewId);
  await logAdminAction({
    actorId: admin.id,
    action: op === "hide" ? "review_hidden" : op === "restore" ? "review_restored" : "review_closed",
    targetType: "review",
    targetId: reviewId,
    comment,
  });
  return done(op === "hide" ? "Opinia ukryta, średnia przeliczona." : op === "restore" ? "Opinia przywrócona." : "Zgłoszenie zamknięte.");
}

/** Treść, którą widzą uczestnicy zamiast usuniętej wiadomości (oryginał zostaje w dzienniku admina). */
const REMOVED_BODY = `Wiadomość usunięta przez zespół ${BRAND_NAME} (naruszenie regulaminu).`;

const decisionSchema = z.object({ messageId: z.uuid(), op: z.enum(["keep", "remove", "warn", "suspend"]) });

/**
 * Decyzja w sprawie zgłoszonej wiadomości: zostaw, usuń treść (z załącznikami), ostrzeż nadawcę (powiadomienie
 * z treścią powodu) albo zawieś konto nadawcy. Poza "zostaw" powód jest wymagany; każda decyzja w dzienniku admina.
 */
export async function resolveMessageReport(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const { messageId, op } = decisionSchema.parse(Object.fromEntries(formData));
  const comment = note(formData);
  if (op !== "keep" && (!comment || comment.length < 5)) {
    return { error: op === "warn" ? "Napisz treść ostrzeżenia (min. 5 znaków): dostanie ją nadawca." : "Podaj powód (min. 5 znaków)." };
  }
  const db = createAdminClient();
  const { data: m } = await db.from("messages").select("id, body, attachments, sender_id, conversation_id").eq("id", messageId).maybeSingle();
  if (!m) return { error: "Nie ma takiej wiadomości." };
  const now = new Date().toISOString();

  if (op === "suspend") {
    const fd = new FormData();
    fd.set("userId", m.sender_id);
    fd.set("reason", comment!);
    const result = await suspendUser({}, fd);
    if (result.error) return result;
  }
  if (op === "remove") {
    const paths = (Array.isArray(m.attachments) ? m.attachments : []).flatMap((a) => (a && typeof a === "object" && "path" in a && typeof a.path === "string" ? [a.path] : []));
    if (paths.length) await db.storage.from(ATTACHMENT_BUCKET).remove(paths);
    const { error } = await db.from("messages").update({ body: REMOVED_BODY, attachments: [], removed_at: now, moderated_at: now }).eq("id", messageId);
    if (error) return { error: "Nie udało się usunąć wiadomości." };
    await logAdminAction({
      actorId: admin.id, action: "message_removed", targetType: "message", targetId: messageId, comment,
      details: { original: m.body, attachments: m.attachments, sender_id: m.sender_id, conversation_id: m.conversation_id },
    });
    return done("Treść usunięta. Uczestnicy widzą informację o usunięciu.");
  }
  if (op === "warn") {
    const { error } = await db.from("notifications").insert({
      user_id: m.sender_id, type: "moderation_warning", payload: { note: comment }, channel: "email", dedupe_key: `moderation_warning:${messageId}`,
    });
    if (error) return { error: "Nie udało się wysłać ostrzeżenia." };
  }

  await db.from("messages").update({ moderated_at: now }).eq("id", messageId);
  await logAdminAction({
    actorId: admin.id,
    action: op === "warn" ? "user_warned" : "message_closed",
    targetType: op === "warn" ? "user" : "message",
    targetId: op === "warn" ? m.sender_id : messageId,
    comment: comment ?? (op === "suspend" ? "konto zawieszone" : null),
    details: { message_id: messageId },
  });
  return done(op === "warn" ? "Ostrzeżenie wysłane (e-mail i powiadomienie w aplikacji)." : op === "suspend" ? "Konto nadawcy zawieszone, zgłoszenie zamknięte." : "Zgłoszenie zamknięte bez zmian.");
}

const conversationSchema = z.object({ conversationId: z.uuid(), op: z.enum(["close", "reopen"]) });

/** Zamknięcie rozmowy (nikt już w niej nie napisze) albo ponowne otwarcie. Powód wymagany przy zamknięciu. */
export async function moderateConversation(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const { conversationId, op } = conversationSchema.parse(Object.fromEntries(formData));
  const comment = note(formData);
  if (op === "close" && (!comment || comment.length < 5)) return { error: "Podaj powód zamknięcia (min. 5 znaków)." };
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { error } = await db
    .from("conversations")
    .update(op === "close" ? { closed_at: now, closed_reason: comment!.slice(0, 300) } : { closed_at: null, closed_reason: null })
    .eq("id", conversationId);
  if (error) return { error: "Nie udało się zapisać." };
  if (op === "close") {
    await db.from("messages").update({ moderated_at: now }).eq("conversation_id", conversationId).not("reported_at", "is", null).is("moderated_at", null);
  }
  await logAdminAction({ actorId: admin.id, action: op === "close" ? "conversation_closed" : "conversation_reopened", targetType: "conversation", targetId: conversationId, comment });
  revalidatePath(`/admin/moderacja/rozmowa/${conversationId}`);
  return done(op === "close" ? "Rozmowa zamknięta. Żadna ze stron nie może już w niej pisać." : "Rozmowa otwarta ponownie.");
}
