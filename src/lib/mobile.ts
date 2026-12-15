import { canJoinLesson, joinOpensLater } from "@/lib/join-window";
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ApiUser,
  ChatMessageItem,
  ConversationDetail,
  ConversationItem,
  LessonDetail,
  LessonListItem,
  LessonMode,
} from "@/lib/api-types";
import type { CurrentUser } from "@/lib/auth";
import { previewCancellation } from "@/lib/booking/lesson-actions";
import { ATTACHMENT_BUCKET, type ChatAttachment } from "@/lib/chat";
import type { Database } from "@/lib/database.types";
import { prepNotes } from "@/lib/day-plan";
import { lessonStatus } from "@/lib/lesson-status";
import { levelLabel } from "@/lib/levels";
import { ref } from "@/lib/ref";
import { createAdminClient } from "@/lib/supabase/admin";
import { walletBalance } from "@/lib/wallet";
import { toWarsaw } from "@/lib/warsaw-time";

/**
 * Dane dla aplikacji mobilnej (/api/v1/*): te same zapytania co strony, zwracane jako JSON.
 * Czytamy klientem z tokenem użytkownika (RLS); zapis idzie przez istniejące funkcje serwera.
 */

type Db = SupabaseClient<Database>;

/** Funkcje serwera (rezerwacje, odwołania, czat) przyjmują użytkownika jak na stronie. */
export function asCurrentUser(user: ApiUser): CurrentUser {
  return { ...user, isSuspended: false, isDeleted: false, signupIncomplete: false };
}

const DISPUTE_WINDOW_MS = 48 * 3_600_000;
const one = <T>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? (value[0] ?? null) : (value ?? null));
const mapsUrl = (place: string | null) => (place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null);

const LESSON_FIELDS =
  "id, number, starts_at, ends_at, status, completion_reason, mode, address, meeting_url, price, tutor_id, student_id, package_purchase_id, payment:payments!lessons_payment_id_fkey(method), student:students(first_name, level, goals, notes, parent_id, user_id), booking:bookings!lessons_booking_id_fkey(notes, pay_direct, offering:tutor_offerings(subject:subjects(name)))";

export async function getLessonDetail(supabase: Db, user: ApiUser, lessonId: string, now: number): Promise<LessonDetail | null> {
  const { data: l } = await supabase.from("lessons").select(LESSON_FIELDS).eq("id", lessonId).maybeSingle();
  if (!l) return null;

  const viewer: LessonDetail["viewer"] = l.tutor_id === user.id ? "tutor" : l.student?.parent_id === user.id ? "payer" : "student";
  const [{ data: tutor }, { data: note }, { data: privateNote }, { data: tutorRow }, { data: review }, { data: disputes }, { data: pending }] = await Promise.all([
    supabase.from("public_tutors").select("display_name, slug").eq("id", l.tutor_id).maybeSingle(),
    supabase.from("lesson_notes").select("topic, went_well, to_improve, homework, progress").eq("lesson_id", l.id).maybeSingle(),
    viewer === "tutor" ? supabase.from("lesson_private_notes").select("body").eq("lesson_id", l.id).maybeSingle() : Promise.resolve({ data: null }),
    viewer === "tutor" ? supabase.from("tutors").select("address").eq("id", user.id).single() : Promise.resolve({ data: null }),
    supabase.from("reviews").select("rating, text").eq("lesson_id", l.id).maybeSingle(),
    supabase.from("disputes").select("status").eq("lesson_id", l.id).order("created_at", { ascending: false }).limit(1),
    supabase.from("lesson_reschedule_requests").select("id, new_starts_at, message").eq("lesson_id", l.id).eq("status", "pending").maybeSingle(),
  ]);
  const balance = viewer === "payer" && l.status === "scheduled" ? await walletBalance(user.id) : 0;

  const starts = Date.parse(l.starts_at);
  const ends = Date.parse(l.ends_at);
  const disputeUntil = ends + DISPUTE_WINDOW_MS;
  const status = lessonStatus(l.status);
  const place = l.mode === "online" ? null : (l.address ?? (l.mode === "at_tutor" ? (tutorRow?.address ?? null) : null));
  const canJoin = !!l.meeting_url && canJoinLesson(l, now);
  const upcoming = ["confirmed", "scheduled"].includes(l.status) && starts > now;

  let cancel: LessonDetail["actions"]["cancel"] = null;
  if (viewer === "tutor" && upcoming) {
    cancel = { message: "Uczeń dostanie pełny zwrot. Odwołania obniżają pozycję w wynikach wyszukiwania.", severe: true, refundChoice: false };
  } else if (viewer === "payer" && upcoming) {
    const decision = await previewCancellation(l.id, "student");
    if (decision && decision.kind !== "not_allowed") {
      cancel = {
        message: decision.message,
        severe: decision.kind === "late_cancel",
        refundChoice: decision.kind === "refund" && l.price > 0 && !l.package_purchase_id && one(l.payment)?.method !== "wallet",
      };
    }
  }

  return {
    id: l.id,
    ref: ref("lesson", l.number),
    viewer,
    date: toWarsaw(new Date(starts)).date,
    start: toWarsaw(new Date(starts)).time,
    end: toWarsaw(new Date(ends)).time,
    startsAt: l.starts_at,
    endsAt: l.ends_at,
    durationMin: Math.round((ends - starts) / 60_000),
    status: l.status,
    statusLabel: status.label,
    statusTone: status.tone,
    subject: l.booking?.offering?.subject?.name ?? "Lekcja",
    studentName: l.student?.first_name ?? "uczeń",
    studentLevel: l.student?.level ? levelLabel(l.student.level) : null,
    tutorName: tutor?.display_name ?? "Korepetytor",
    tutorSlug: tutor?.slug ?? null,
    mode: l.mode as LessonMode,
    place,
    mapsUrl: l.mode === "at_student" || viewer !== "tutor" ? mapsUrl(place) : null,
    meetingUrl: canJoin ? l.meeting_url : null,
    joinOpensLater: joinOpensLater(l, now),
    price: l.price,
    payDirect: l.booking?.pay_direct ?? false,
    prep:
      viewer === "tutor"
        ? prepNotes({ bookingNotes: l.booking?.notes ?? null, goals: l.student?.goals ?? null, studentNotes: l.student?.notes ?? null, lastNote: null, privateNote: null })
        : [],
    note: note
      ? { topic: note.topic, wentWell: note.went_well, toImprove: note.to_improve, homework: note.homework, progress: note.progress }
      : null,
    privateNote: privateNote?.body ?? null,
    review: review ? { rating: review.rating, text: review.text } : null,
    dispute: disputes?.[0] ? { open: disputes[0].status === "open" } : null,
    pendingReschedule: pending
      ? {
          id: pending.id,
          newStartsAt: pending.new_starts_at,
          date: toWarsaw(new Date(pending.new_starts_at)).date,
          start: toWarsaw(new Date(pending.new_starts_at)).time,
          message: pending.message,
        }
      : null,
    actions: {
      markOutcome: viewer === "tutor" && l.status === "confirmed" && now >= starts,
      editNote: viewer === "tutor" && ["confirmed", "completed", "paid_out", "disputed"].includes(l.status) && now >= starts,
      cancel,
      pay: viewer === "payer" && l.status === "scheduled",
      payWithWallet: viewer === "payer" && l.status === "scheduled" && l.price > 0 && balance >= l.price,
      message: viewer !== "student",
      // te same warunki co na stronie (/panel/lekcje/[id])
      review:
        viewer === "payer" && !review && ["completed", "paid_out"].includes(l.status) && !["late_cancel", "student_no_show"].includes(l.completion_reason ?? ""),
      disputeUntil:
        viewer === "payer" && l.status === "completed" && l.price > 0 && !l.booking?.pay_direct && now <= disputeUntil && !disputes?.length ? new Date(disputeUntil).toISOString() : null,
      reschedule: viewer === "payer" && l.status === "confirmed" && starts > now && !pending && !!cancel,
      decideReschedule: viewer === "tutor" && l.status === "confirmed" && !!pending,
    },
  };
}

export const LESSON_VIEWS = {
  upcoming: ["held", "scheduled", "confirmed"],
  past: ["completed", "paid_out", "disputed", "refunded"],
  cancelled: ["cancelled"],
} as const;
export type LessonView = keyof typeof LESSON_VIEWS;

export async function listLessons(supabase: Db, user: ApiUser, view: LessonView, now: number): Promise<LessonListItem[]> {
  let query = supabase
    .from("lessons")
    .select("id, starts_at, ends_at, status, mode, tutor_id, student:students(first_name), booking:bookings!lessons_booking_id_fkey(offering:tutor_offerings(subject:subjects(name)))")
    .in("status", [...LESSON_VIEWS[view]])
    .order("starts_at", { ascending: view === "upcoming" })
    .limit(50);
  if (user.role === "tutor") query = query.eq("tutor_id", user.id);
  if (view === "upcoming") query = query.gte("ends_at", new Date(now).toISOString());
  const { data: lessons } = await query;

  const tutorIds = [...new Set((lessons ?? []).map((l) => l.tutor_id))];
  const { data: tutors } = tutorIds.length ? await supabase.from("public_tutors").select("id, display_name, slug, photo_url").in("id", tutorIds) : { data: [] };
  const tutorById = new Map((tutors ?? []).map((t) => [t.id, t]));

  return (lessons ?? []).map((l) => {
    const status = lessonStatus(l.status);
    // korepetytor z widoku publicznego (zniknie, gdy ukryje profil); dla korepetytora rozmówcą jest uczeń
    const tutor = user.role === "tutor" ? undefined : tutorById.get(l.tutor_id);
    return {
      id: l.id,
      date: toWarsaw(new Date(l.starts_at)).date,
      start: toWarsaw(new Date(l.starts_at)).time,
      end: toWarsaw(new Date(l.ends_at)).time,
      subject: l.booking?.offering?.subject?.name ?? "Lekcja",
      studentName: l.student?.first_name ?? "uczeń",
      partnerName: user.role === "tutor" ? (l.student?.first_name ?? "uczeń") : (tutor?.display_name ?? "Korepetytor"),
      tutorSlug: tutor?.slug ?? null,
      partnerPhotoUrl: tutor?.photo_url ?? null,
      status: l.status,
      statusLabel: status.label,
      statusTone: status.tone,
      mode: l.mode as LessonMode,
    };
  });
}

/** Imiona rozmówców: korepetytor z widoku publicznego, rodzic przez funkcję (korepetytor nie widzi profili rodziców). */
async function partnerNames(supabase: Db, user: ApiUser, conversations: { tutor_id: string; parent_id: string }[]) {
  if (user.role === "tutor") {
    const { data } = await supabase.rpc("conversation_partner_names");
    const byParent = new Map((data ?? []).map((p) => [p.parent_id, p.first_name]));
    return (c: { parent_id: string }) => byParent.get(c.parent_id) ?? "Rodzic";
  }
  const ids = [...new Set(conversations.map((c) => c.tutor_id))];
  const { data } = ids.length ? await supabase.from("public_tutors").select("id, display_name, slug").in("id", ids) : { data: [] };
  const byTutor = new Map((data ?? []).map((t) => [t.id, t.display_name]));
  return (c: { tutor_id: string }) => byTutor.get(c.tutor_id) ?? "Korepetytor";
}

export async function listConversations(supabase: Db, user: ApiUser): Promise<ConversationItem[]> {
  const { data: conversations } = await supabase
    .from("conversations")
    .select("id, tutor_id, parent_id, last_message_at, tutor_last_read_at, parent_last_read_at, messages(body, created_at, sender_id)")
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { referencedTable: "messages", ascending: false })
    .limit(1, { referencedTable: "messages" });
  const nameOf = await partnerNames(supabase, user, conversations ?? []);
  return (conversations ?? []).map((c) => {
    const last = c.messages[0];
    const myRead = user.role === "tutor" ? c.tutor_last_read_at : c.parent_last_read_at;
    return {
      id: c.id,
      partnerName: nameOf(c),
      lastMessage: last?.body ?? null,
      lastAt: last?.created_at ?? null,
      unread: !!last && last.sender_id !== user.id && (!myRead || last.created_at > myRead),
    };
  });
}

/** Wiadomości z podpisanymi linkami do załączników (ważne 10 minut). */
export async function toChatItems(
  user: ApiUser,
  rows: { id: string; sender_id: string; body: string; is_masked: boolean; created_at: string; attachments: unknown }[],
): Promise<ChatMessageItem[]> {
  const storage = createAdminClient().storage.from(ATTACHMENT_BUCKET);
  return Promise.all(
    rows.map(async (m) => {
      const files = Array.isArray(m.attachments) ? (m.attachments as ChatAttachment[]) : [];
      const attachments = await Promise.all(
        files.map(async (a) => {
          // bez wymuszonego pobierania: zdjęcia i PDF otwierają się w podglądzie (zapis osobnym przyciskiem)
          const { data } = await storage.createSignedUrl(a.path, 600);
          return { name: a.name, size: a.size, type: a.type, url: data?.signedUrl ?? "" };
        }),
      );
      return { id: m.id, mine: m.sender_id === user.id, body: m.body, isMasked: m.is_masked, createdAt: m.created_at, attachments };
    }),
  );
}

export async function getConversation(supabase: Db, user: ApiUser, id: string, after: string | null): Promise<ConversationDetail | null> {
  const { data: conv } = await supabase.from("conversations").select("id, tutor_id, parent_id, contact_unlocked").eq("id", id).maybeSingle();
  if (!conv) return null;
  let query = supabase
    .from("messages")
    .select("id, sender_id, body, is_masked, created_at, attachments")
    .eq("conversation_id", id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (after) query = query.gt("created_at", after);
  const partnerId = user.id === conv.tutor_id ? conv.parent_id : conv.tutor_id;
  const [{ data: messages }, nameOf, { data: tutor }, { data: block }] = await Promise.all([
    query,
    partnerNames(supabase, user, [conv]),
    supabase.from("public_tutors").select("slug").eq("id", conv.tutor_id).maybeSingle(),
    supabase.from("user_blocks").select("blocked_id").eq("blocker_id", user.id).eq("blocked_id", partnerId).maybeSingle(),
  ]);
  return {
    id: conv.id,
    partnerName: nameOf(conv),
    contactUnlocked: conv.contact_unlocked,
    blockedByMe: !!block,
    tutorSlug: user.role === "tutor" ? null : (tutor?.slug ?? null),
    messages: await toChatItems(user, (messages ?? []).reverse()),
  };
}

