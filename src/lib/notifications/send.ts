import "server-only";
import { publicEnv } from "@/lib/env";
import { buildCalendar } from "@/lib/ical";
import { BRAND_NAME } from "@/lib/brand";
import { sendPush } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";
import { parsePrefs, wants } from "./categories";
import { type EmailContext, type RenderedEmail, renderEmail } from "./templates";

/**
 * Wysyłka kolejki `notifications` (SPEC.md "Powiadomienia").
 * Z RESEND_API_KEY → Resend REST API; bez klucza → tylko log (sent_via = 'log'),
 * żeby lokalnie i w testach nic nie wychodziło na zewnątrz.
 */

type Admin = ReturnType<typeof createAdminClient>;
type Payload = Record<string, unknown>;

const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const num = (v: unknown) => (typeof v === "number" ? v : undefined);

async function lessonContext(admin: Admin, lessonId: string) {
  const { data } = await admin
    .from("lessons")
    .select(
      "id, starts_at, ends_at, mode, address, meeting_url, price, student:students(first_name), booking:bookings(pay_direct, offering:tutor_offerings(subject:subjects(name)), tutor:tutors(display_name))",
    )
    .eq("id", lessonId)
    .maybeSingle();
  return data;
}

async function buildContext(admin: Admin, userId: string, type: string, payload: Payload) {
  const [{ data: profile }, { data: user }] = await Promise.all([
    admin.from("profiles").select("full_name, role, notification_prefs").eq("id", userId).maybeSingle(),
    admin.auth.admin.getUserById(userId),
  ]);
  const email = user?.user?.email;
  if (!email) return null;

  const ctx: EmailContext = {
    appUrl: publicEnv().NEXT_PUBLIC_APP_URL,
    recipientName: profile?.full_name?.split(" ")[0] || "",
    recipientIsTutor: profile?.role === "tutor",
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
    // stały termin: "wtorki 17:00" i imiona (bez lekcji w treści)
    standingWhen: str(payload.when),
    tutorName: str(payload.tutor_name),
    studentName: str(payload.student_name),
  };
  // spór trafia do admina, ale link do lekcji prowadzi do panelu admina
  if (type === "dispute_opened") ctx.recipientIsTutor = false;

  let lesson: Awaited<ReturnType<typeof lessonContext>> = null;
  if (ctx.lessonId) {
    lesson = await lessonContext(admin, ctx.lessonId);
    ctx.subject = lesson?.booking?.offering?.subject?.name;
    ctx.tutorName = lesson?.booking?.tutor?.display_name;
    ctx.studentName = lesson?.student?.first_name;
    ctx.mode = lesson?.mode;
    ctx.payDirect = lesson?.booking?.pay_direct ?? false;
    if (ctx.payDirect) ctx.amount ??= lesson?.price;
  }
  if (type === "package_ending" && str(payload.package_id)) {
    const { data: pkg } = await admin
      .from("package_purchases")
      .select("booking:bookings(offering:tutor_offerings(subject:subjects(name)))")
      .eq("id", str(payload.package_id)!)
      .maybeSingle();
    ctx.subject = pkg?.booking?.offering?.subject?.name;
  }
  return { email, ctx, lesson, prefs: parsePrefs(profile?.notification_prefs) };
}

function icsFor(lesson: NonNullable<Awaited<ReturnType<typeof lessonContext>>>, ctx: EmailContext): string {
  return buildCalendar({
    name: BRAND_NAME,
    events: [
      {
        uid: `${lesson.id}@korki`,
        start: new Date(lesson.starts_at),
        end: new Date(lesson.ends_at),
        summary: [ctx.subject ?? "Lekcja", ctx.recipientIsTutor ? ctx.studentName : ctx.tutorName].filter(Boolean).join(", "),
        location: lesson.mode === "online" ? (lesson.meeting_url ?? "Online") : (lesson.address ?? undefined),
        url: `${ctx.appUrl}/${ctx.recipientIsTutor ? "tutor" : "panel"}/lekcje/${lesson.id}`,
      },
    ],
  });
}

async function deliver(to: string, email: RenderedEmail, ics?: string): Promise<{ via: string; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.info(`[e-mail/log] do: ${to} · ${email.subject}`);
    return { via: "log" };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || `${BRAND_NAME} <onboarding@resend.dev>`,
      to: [to],
      subject: email.subject,
      html: email.html,
      text: email.text,
      attachments: ics ? [{ filename: "lekcja.ics", content: Buffer.from(ics).toString("base64") }] : undefined,
    }),
  });
  if (!res.ok) return { via: "resend", error: `HTTP ${res.status}: ${(await res.text()).slice(0, 300)}` };
  return { via: "resend" };
}

export interface SendResult {
  enqueued: boolean;
  processed: number;
  sent: number;
  failed: number;
}

/** Dopisuje powiadomienia czasowe (przypomnienia itd.) i wysyła, co jest należne. */
export async function sendDueNotifications(limit = 50): Promise<SendResult> {
  const admin = createAdminClient();
  const { error: enqueueError } = await admin.rpc("enqueue_time_based_notifications");
  const { data: due, error } = await admin.rpc("notifications_due", { p_limit: limit });
  if (error) throw new Error(`notifications_due: ${error.message}`);

  let sent = 0;
  let failed = 0;
  for (const n of due ?? []) {
    try {
      const built = await buildContext(admin, n.user_id, n.type, (n.payload ?? {}) as Payload);
      const email = built && renderEmail(n.type, built.ctx);
      if (!built || !email) {
        await admin.rpc("mark_notification_sent", { p_id: n.id, p_via: "skip", p_error: built ? "brak szablonu" : "brak adresu e-mail" });
        failed++;
        continue;
      }
      const ics = email.attachIcs && built.lesson ? icsFor(built.lesson, built.ctx) : undefined;
      // wyłączone w ustawieniach: nie wysyłamy, ale wpis zostaje na liście powiadomień w aplikacji
      const result = wants(built.prefs, n.type, "email") ? await deliver(built.email, email, ics) : { via: "muted" };
      // push w aplikacji; wiadomości z czatu idą pushem od razu przy wysyłce (lib/chat.ts)
      if (n.type !== "new_message" && wants(built.prefs, n.type, "push")) {
        await sendPush([n.user_id], {
          title: BRAND_NAME,
          body: email.subject,
          path: built.ctx.lessonId ? `/lekcja/${built.ctx.lessonId}` : built.ctx.conversationId ? `/rozmowa/${built.ctx.conversationId}` : undefined,
        });
      }
      await admin.rpc("mark_notification_sent", { p_id: n.id, p_via: result.via, p_error: result.error });
      if (result.error) failed++;
      else sent++;
    } catch (e) {
      await admin.rpc("mark_notification_sent", { p_id: n.id, p_via: "error", p_error: String(e).slice(0, 300) });
      failed++;
    }
  }
  return { enqueued: !enqueueError, processed: due?.length ?? 0, sent, failed };
}
