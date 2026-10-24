import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NotificationItem } from "@/lib/api-types";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import { type EmailContext, renderEmail } from "./templates";

/**
 * Lista powiadomień do dzwonka w aplikacji: te same wpisy co kolejka e-maili (public.notifications),
 * tytuł jak temat e-maila. Czyta klient użytkownika, więc RLS pokazuje tylko jego wpisy i jego lekcje.
 */

const FEED_LIMIT = 50;
const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const num = (v: unknown) => (typeof v === "number" ? v : undefined);

/** Ekran w aplikacji, który otwiera stuknięcie w powiadomienie. */
function appPath(type: string, payload: Record<string, unknown>, isTutor: boolean): string | null {
  if (str(payload.lesson_id)) return `/lekcja/${str(payload.lesson_id)}`;
  if (str(payload.conversation_id)) return `/rozmowa/${str(payload.conversation_id)}`;
  if (type === "payout_sent") return "/zarobki";
  if (type === "package_ending") return isTutor ? null : "/platnosci";
  if (type === "verification_decision") return "/weryfikacja";
  if (type.startsWith("standing_")) return "/stale-terminy";
  return null;
}

/** Strona www dla tego samego powiadomienia (dzwonek w nagłówku strony). */
function webPath(type: string, payload: Record<string, unknown>, isTutor: boolean): string | null {
  if (type === "dispute_opened") return "/admin/spory";
  if (str(payload.lesson_id)) return `/${isTutor ? "tutor" : "panel"}/lekcje/${str(payload.lesson_id)}`;
  if (str(payload.conversation_id)) return `/wiadomosci/${str(payload.conversation_id)}`;
  if (type === "payout_sent") return "/tutor/finanse";
  if (type === "package_ending") return "/panel";
  if (type === "verification_decision") return "/tutor/weryfikacja";
  if (type.startsWith("standing_")) return "/stale-terminy";
  return null;
}

export async function notificationFeed(
  supabase: SupabaseClient<Database>,
  user: { id: string; role: string; fullName: string },
): Promise<{ items: NotificationItem[]; unread: number }> {
  const { data: rows } = await supabase
    .from("notifications")
    .select("id, type, payload, read_at, created_at, scheduled_for")
    .eq("user_id", user.id)
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for", { ascending: false })
    .limit(FEED_LIMIT);

  const payloads = (rows ?? []).map((r) => (r.payload && typeof r.payload === "object" && !Array.isArray(r.payload) ? (r.payload as Record<string, unknown>) : {}));
  const lessonIds = [...new Set(payloads.map((p) => str(p.lesson_id)).filter((id): id is string => !!id))];
  const { data: lessons } = lessonIds.length
    ? await supabase
        .from("lessons")
        .select("id, mode, student:students(first_name), booking:bookings(offering:tutor_offerings(subject:subjects(name)), tutor:tutors(display_name))")
        .in("id", lessonIds)
    : { data: [] };
  const byId = new Map((lessons ?? []).map((l) => [l.id, l]));
  const isTutor = user.role === "tutor";

  const items = (rows ?? []).flatMap((r, i): NotificationItem[] => {
    const payload = payloads[i];
    const lesson = byId.get(str(payload.lesson_id) ?? "");
    const ctx: EmailContext = {
      appUrl: publicEnv().NEXT_PUBLIC_APP_URL,
      recipientName: user.fullName.split(" ")[0] ?? "",
      recipientIsTutor: isTutor,
      lessonId: str(payload.lesson_id),
      startsAt: str(payload.starts_at),
      hours: num(payload.hours),
      amount: num(payload.amount),
      conversationId: str(payload.conversation_id),
      packageLeft: num(payload.left),
      packageValidUntil: str(payload.valid_until),
      reason: str(payload.reason),
      decision: str(payload.decision),
      note: str(payload.note),
      standingWhen: str(payload.when),
      subject: lesson?.booking?.offering?.subject?.name,
      tutorName: lesson?.booking?.tutor?.display_name ?? str(payload.tutor_name),
      studentName: lesson?.student?.first_name ?? str(payload.student_name),
      mode: lesson?.mode,
    };
    const email = renderEmail(r.type, ctx);
    if (!email) return [];
    return [
      {
        id: r.id,
        type: r.type,
        title: email.subject,
        createdAt: r.scheduled_for,
        read: !!r.read_at,
        path: appPath(r.type, payload, isTutor),
        webPath: webPath(r.type, payload, isTutor),
      },
    ];
  });
  return { items, unread: items.filter((n) => !n.read).length };
}
