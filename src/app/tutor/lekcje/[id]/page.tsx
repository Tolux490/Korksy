import { canJoinLesson } from "@/lib/join-window";
import { joinVia } from "@/lib/meeting-link";
import { CalendarPlus, ChevronLeft, MessageCircle, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { openLessonConversation } from "@/app/wiadomosci/actions";
import { requireRole } from "@/lib/auth";
import { previewCancellation } from "@/lib/booking/lesson-actions";
import { requestTime } from "@/lib/clock";
import { lessonStatus } from "@/lib/lesson-status";
import { levelLabel } from "@/lib/levels";
import { formatPLN } from "@/lib/money/split";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { publicEnv } from "@/lib/env";
import { googleCalendarUrl } from "@/lib/ical";
import { LessonNoteForm, OutcomeForm, RescheduleDecision, TutorCancelForm } from "./tutor-lesson-forms";
import { ref } from "@/lib/ref";

export const metadata: Metadata = { title: "Lekcja" };

const COMPLETION: Record<string, string> = {
  attended: "oznaczona jako odbyta",
  auto: "uznana za odbytą automatycznie",
  late_cancel: "uczeń odwołał za późno, więc lekcja jest płatna",
  student_no_show: "uczeń nie przyszedł, więc lekcja jest płatna",
};

export default async function TutorLessonPage({ params }: PageProps<"/tutor/lekcje/[id]">) {
  const user = await requireRole(["tutor"]);
  const { id } = await params;
  const supabase = await createClient();

  const { data: lesson } = await supabase
    .from("lessons")
    .select(
      "id, number, starts_at, ends_at, status, completion_reason, mode, address, meeting_url, price, platform_fee, tutor_net, student:students(first_name, level, goals, notes), booking:bookings(type, notes, pay_direct, offering:tutor_offerings(subject:subjects(name)))",
    )
    .eq("id", id)
    .eq("tutor_id", user.id)
    .maybeSingle();
  if (!lesson) notFound();

  const [{ data: request }, { data: transfer }, { data: note }, { data: privateNote }] = await Promise.all([
    supabase
      .from("lesson_reschedule_requests")
      .select("id, new_starts_at, message")
      .eq("lesson_id", id)
      .eq("status", "pending")
      .maybeSingle(),
    supabase.from("transfers").select("amount, created_at").eq("lesson_id", id).maybeSingle(),
    supabase.from("lesson_notes").select("topic, went_well, to_improve, homework, progress").eq("lesson_id", id).maybeSingle(),
    supabase.from("lesson_private_notes").select("body").eq("lesson_id", id).maybeSingle(),
  ]);

  const now = requestTime();
  const starts = Date.parse(lesson.starts_at);
  const ends = Date.parse(lesson.ends_at);
  const started = now >= starts;
  const status = lessonStatus(lesson.status);
  const cancellation = lesson.status === "confirmed" ? await previewCancellation(id, "tutor") : null;
  const canJoin = canJoinLesson(lesson, now);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/tutor" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Pulpit
      </Link>

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[1.75rem] leading-tight sm:text-3xl first-letter:uppercase">{formatLessonTime(lesson.starts_at)}</h1>
          <Badge variant={status.tone}>{status.label}</Badge>
          <span className="text-muted-foreground text-xs">Nr {ref("lesson", lesson.number)}</span>
        </div>
        <p className="text-sm">
          {[
            lesson.booking?.offering?.subject?.name,
            `${Math.round((ends - starts) / 60_000)} min`,
            lesson.booking?.type === "trial" ? "lekcja próbna" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <p>
            Uczeń: <span className="font-medium">{lesson.student?.first_name}</span>
            {lesson.student?.level && <span className="text-muted-foreground"> · {levelLabel(lesson.student.level)}</span>}
          </p>
          <form action={openLessonConversation}>
            <input type="hidden" name="lessonId" value={id} />
            <button type="submit" className="inline-flex items-center gap-1 underline underline-offset-4">
              <MessageCircle className="size-4" aria-hidden /> Napisz do rodzica
            </button>
          </form>
        </div>
        <p className="text-muted-foreground text-sm">
          {lesson.mode === "online" ? "Online (Jitsi)" : lesson.mode === "at_tutor" ? "U Ciebie" : `U ucznia: ${lesson.address ?? "brak adresu"}`}
        </p>
        {lesson.completion_reason && <p className="text-muted-foreground text-sm">Lekcja {COMPLETION[lesson.completion_reason]}.</p>}
      </section>

      {canJoin && lesson.meeting_url && (
        <div className="flex flex-col gap-1">
          <a href={lesson.meeting_url} target="_blank" rel="noreferrer" className={buttonVariants({ className: "self-start" })}>
            <Video aria-hidden /> Dołącz do lekcji{joinVia(lesson.meeting_url)}
          </a>
          <p className="text-muted-foreground text-xs">Link działa do 10 minut po końcu lekcji, więc można spokojnie dokończyć albo wrócić po rozłączeniu.</p>
        </div>
      )}

      {["confirmed", "scheduled"].includes(lesson.status) && Date.parse(lesson.ends_at) > now && (
        <div className="flex flex-wrap gap-2">
          <a
            href={googleCalendarUrl({
              start: new Date(lesson.starts_at),
              end: new Date(lesson.ends_at),
              summary: `${lesson.booking?.offering?.subject?.name ?? "Lekcja"}: ${lesson.student?.first_name ?? "uczeń"}`,
              description: `Szczegóły lekcji: ${publicEnv().NEXT_PUBLIC_APP_URL}/tutor/lekcje/${id}`,
              location: lesson.mode === "online" ? "Online" : (lesson.address ?? undefined),
            })}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <CalendarPlus aria-hidden /> Google Calendar
          </a>
          <a href={`/api/lessons/${id}/ics`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <CalendarPlus aria-hidden /> Apple / Outlook
          </a>
        </div>
      )}

      {(lesson.booking?.notes || lesson.student?.goals || lesson.student?.notes) && (
        <section className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
          {lesson.booking?.notes && (
            <p className="[overflow-wrap:anywhere]">
              <span className="text-muted-foreground">Wiadomość przy rezerwacji: </span>
              {lesson.booking.notes}
            </p>
          )}
          {lesson.student?.goals && (
            <p>
              <span className="text-muted-foreground">Cel: </span>
              {lesson.student.goals}
            </p>
          )}
          {lesson.student?.notes && (
            <p>
              <span className="text-muted-foreground">Uwagi: </span>
              {lesson.student.notes}
            </p>
          )}
        </section>
      )}

      {request && lesson.status === "confirmed" && (
        <section className="flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
          <h2 className="text-lg">Prośba o przeniesienie</h2>
          <p className="text-sm">
            Nowy termin: <span className="font-medium first-letter:uppercase">{formatLessonTime(request.new_starts_at)}</span>
          </p>
          {request.message && <p className="text-muted-foreground text-sm">„{request.message}”</p>}
          <RescheduleDecision lessonId={id} requestId={request.id} />
        </section>
      )}

      {lesson.status === "confirmed" && started && (
        <section className="flex flex-col gap-3 rounded-xl border p-4">
          <h2 className="text-lg">Jak poszła lekcja?</h2>
          <OutcomeForm lessonId={id} />
        </section>
      )}

      {started && ["confirmed", "completed", "paid_out", "disputed"].includes(lesson.status) && lesson.completion_reason !== "late_cancel" && (
        <section className="flex flex-col gap-3 rounded-xl border p-4">
          <h2 className="text-lg">Notatka z lekcji</h2>
          <LessonNoteForm lessonId={id} note={note} privateNote={privateNote?.body ?? null} />
        </section>
      )}

      {cancellation && cancellation.kind !== "not_allowed" && (
        <section className="flex flex-col gap-3 rounded-xl border p-4">
          <h2 className="text-lg">{started ? "Lekcja się nie odbyła?" : "Nie możesz poprowadzić lekcji?"}</h2>
          <TutorCancelForm lessonId={id} message={cancellation.message} started={started} />
        </section>
      )}

      {lesson.booking?.pay_direct ? (
        <section className="text-muted-foreground flex flex-col gap-1 text-sm">
          <p>
            Cena: <span className="text-foreground font-medium">{formatPLN(lesson.price)}</span> · bez prowizji
          </p>
          <p>Uczeń płaci Ci bezpośrednio (gotówka, BLIK albo przelew). Sposób płatności ustalcie na czacie.</p>
        </section>
      ) : (
        <section className="text-muted-foreground flex flex-col gap-1 text-sm">
          <p>
            Cena: {formatPLN(lesson.price)} · prowizja: {formatPLN(lesson.platform_fee ?? 0)} · dla Ciebie:{" "}
            <span className="text-foreground font-medium">{formatPLN(lesson.tutor_net ?? 0)}</span>
          </p>
          <p>
            {lesson.status === "paid_out"
              ? transfer
                ? `Wypłacone ${formatLessonTime(transfer.created_at)}.`
                : "Rozliczone."
              : ["completed", "confirmed"].includes(lesson.status)
                ? "Wypłata 48 h po lekcji. Tyle czasu uczeń ma na zgłoszenie problemu."
                : lesson.status === "disputed"
                  ? "Wypłata wstrzymana. Uczeń zgłosił problem i czekamy na decyzję zespołu."
                  : ""}
          </p>
        </section>
      )}
    </div>
  );
}
