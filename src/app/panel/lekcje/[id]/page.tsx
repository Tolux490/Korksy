import { canJoinLesson } from "@/lib/join-window";
import { joinVia } from "@/lib/meeting-link";
import { CalendarPlus, ChevronLeft, MessageCircle, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { todayInWarsaw } from "@/lib/availability";
import { openLessonConversation } from "@/app/wiadomosci/actions";
import { requireRole } from "@/lib/auth";
import { previewCancellation } from "@/lib/booking/lesson-actions";
import { requestTime } from "@/lib/clock";
import { lessonStatus } from "@/lib/lesson-status";
import { formatPLN } from "@/lib/money/split";
import { STUDENT_AREA_ROLES } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { publicEnv } from "@/lib/env";
import { googleCalendarUrl } from "@/lib/ical";
import { CancelForm, DisputeForm, PayLessonForm, RescheduleForm, ReviewForm } from "./lesson-forms";
import { ref } from "@/lib/ref";
import { walletBalance } from "@/lib/wallet";

export const metadata: Metadata = { title: "Lekcja" };

const DISPUTE_WINDOW_H = 48;

export default async function PayerLessonPage({ params }: PageProps<"/panel/lekcje/[id]">) {
  const user = await requireRole(STUDENT_AREA_ROLES);
  const { id } = await params;
  const supabase = await createClient();

  // RLS: rodzic widzi lekcje swoich dzieci, konto dziecka — swoje
  const { data: lesson } = await supabase
    .from("lessons")
    .select(
      "id, number, starts_at, ends_at, status, completion_reason, mode, address, meeting_url, price, tutor_id, package_purchase_id, payment:payments!lessons_payment_id_fkey(method), student:students(first_name), booking:bookings!lessons_booking_id_fkey(type, notes, series_payment, pay_direct, stripe_payment_method_id, offering:tutor_offerings(subject:subjects(name)))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!lesson) notFound();

  const isPayer = user.role !== "student_minor";
  const [{ data: tutor }, { data: refunds }, { data: disputes }, { data: pendingRequest }, { data: note }, { data: review }] = await Promise.all([
    supabase.from("public_tutors").select("slug, display_name").eq("id", lesson.tutor_id).maybeSingle(),
    isPayer ? supabase.from("refunds").select("amount, created_at").eq("lesson_id", id) : Promise.resolve({ data: [] }),
    supabase.from("disputes").select("status, reason, created_at").eq("lesson_id", id).order("created_at", { ascending: false }),
    supabase.from("lesson_reschedule_requests").select("new_starts_at").eq("lesson_id", id).eq("status", "pending").maybeSingle(),
    supabase.from("lesson_notes").select("topic, went_well, to_improve, homework, progress").eq("lesson_id", id).maybeSingle(),
    supabase.from("reviews").select("rating, text").eq("lesson_id", id).maybeSingle(),
  ]);
  const paymentMethod = lesson.payment?.method ?? null;
  const [balance, { data: walletCredits }] = isPayer
    ? await Promise.all([walletBalance(user.id), supabase.from("wallet_entries").select("amount").eq("lesson_id", id).in("kind", ["refund_credit", "adjustment"])])
    : [0, { data: [] as { amount: number }[] }];
  const creditedToWallet = (walletCredits ?? []).reduce((sum, w) => sum + w.amount, 0);
  const canReview =
    isPayer && !review && ["completed", "paid_out"].includes(lesson.status) &&
    !["late_cancel", "student_no_show"].includes(lesson.completion_reason ?? "") && lesson.price >= 0;

  const now = requestTime();
  const starts = Date.parse(lesson.starts_at);
  const ends = Date.parse(lesson.ends_at);
  const duration = Math.round((ends - starts) / 60_000);
  const status = lessonStatus(lesson.status);
  const canJoin = canJoinLesson(lesson, now);
  const cancellation =
    isPayer && ["confirmed", "scheduled"].includes(lesson.status) && starts > now ? await previewCancellation(id, "student") : null;
  const disputeDeadline = ends + DISPUTE_WINDOW_H * 3_600_000;
  const canDispute = isPayer && lesson.status === "completed" && lesson.price > 0 && !lesson.booking?.pay_direct && now <= disputeDeadline;
  const refunded = (refunds ?? []).reduce((sum, r) => sum + r.amount, 0);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/panel" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Moje lekcje
      </Link>

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[1.75rem] leading-tight sm:text-3xl first-letter:uppercase">{formatLessonTime(lesson.starts_at)}</h1>
          <Badge variant={status.tone}>{status.label}</Badge>
          <span className="text-muted-foreground text-xs">Nr {ref("lesson", lesson.number)}</span>
        </div>
        <p className="text-sm">
          {[lesson.booking?.offering?.subject?.name, `${duration} min`, lesson.student?.first_name].filter(Boolean).join(" · ")}
          {lesson.booking?.type === "trial" && " · lekcja próbna"}
          {lesson.booking?.type === "series" && " · seria cotygodniowa"}
          {lesson.package_purchase_id && " · z pakietu"}
        </p>
        {tutor && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <p>
              Korepetytor:{" "}
              <Link href={`/korepetytor/${tutor.slug}`} className="underline underline-offset-4">
                {tutor.display_name}
              </Link>
            </p>
            {isPayer && (
              <form action={openLessonConversation}>
                <input type="hidden" name="lessonId" value={id} />
                <button type="submit" className="inline-flex items-center gap-1 underline underline-offset-4">
                  <MessageCircle className="size-4" aria-hidden /> Napisz do korepetytora
                </button>
              </form>
            )}
          </div>
        )}
        {lesson.status === "confirmed" && (
          <p className="text-muted-foreground text-sm">
            {lesson.mode === "online" ? "Lekcja online (Jitsi)" : `Adres: ${lesson.address ?? "brak"}`}
          </p>
        )}
        {lesson.completion_reason === "late_cancel" && (
          <p className="text-muted-foreground text-sm">Odwołana za późno, więc zgodnie z zasadami bez zwrotu.</p>
        )}
      </section>

      {canJoin && lesson.meeting_url && (
        <div className="flex flex-col gap-1">
          <a href={lesson.meeting_url} target="_blank" rel="noreferrer" className={buttonVariants({ className: "self-start" })}>
            <Video aria-hidden /> Dołącz do lekcji{joinVia(lesson.meeting_url)}
          </a>
          <p className="text-muted-foreground text-xs">Po przypadkowym wyjściu kliknij jeszcze raz: link działa do 10 minut po końcu lekcji.</p>
        </div>
      )}

      {lesson.status === "confirmed" && (
        <div className="flex flex-wrap gap-2">
          {lesson.mode === "online" && lesson.meeting_url && !canJoin && starts > now && (
            <span className="text-muted-foreground self-center text-sm">Link do lekcji pojawi się 10 minut przed startem.</span>
          )}
          {isPayer && (
            <>
              <a
                href={googleCalendarUrl({
                  start: new Date(lesson.starts_at),
                  end: new Date(lesson.ends_at),
                  summary: `${lesson.booking?.offering?.subject?.name ?? "Lekcja"}${tutor?.display_name ? `, ${tutor.display_name}` : ""}`,
                  description: `Szczegóły lekcji: ${publicEnv().NEXT_PUBLIC_APP_URL}/panel/lekcje/${id}`,
                  location: lesson.mode === "online" ? "Online" : (lesson.address ?? undefined),
                })}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "outline" })}
              >
                <CalendarPlus aria-hidden /> Google Calendar
              </a>
              <a href={`/api/lessons/${id}/ics`} className={buttonVariants({ variant: "outline" })}>
                <CalendarPlus aria-hidden /> Apple / Outlook
              </a>
            </>
          )}
        </div>
      )}

      {isPayer && lesson.status === "scheduled" && (
        <section className="flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
          <h2 className="text-lg">Lekcja z serii czeka na płatność</h2>
          <p className="text-muted-foreground text-sm">
            {lesson.booking?.stripe_payment_method_id
              ? "Pobierzemy opłatę z zapisanej karty 72 h przed lekcją. Możesz też zapłacić od razu."
              : "Zapłać najpóźniej 24 h przed lekcją. Inaczej termin wróci do korepetytora."}
          </p>
          <PayLessonForm
            lessonId={id}
            label={`Opłać kartą lub BLIK-iem (${formatPLN(lesson.price)})`}
            walletLabel={balance >= lesson.price ? `Zapłać z salda (${formatPLN(lesson.price)})` : undefined}
          />
        </section>
      )}

      {lesson.booking?.notes && (
        <section className="rounded-xl border p-4 text-sm">
          <p className="text-muted-foreground text-xs">Twoja wiadomość do korepetytora</p>
          <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{lesson.booking.notes}</p>
        </section>
      )}

      {cancellation && cancellation.kind !== "not_allowed" && (
        <section className="flex flex-col gap-4 rounded-xl border p-4">
          <h2 className="text-lg">Zmiana planów?</h2>
          {lesson.status === "scheduled" ? null : pendingRequest ? (
            <p className="text-sm">
              Czekasz na odpowiedź korepetytora w sprawie terminu:{" "}
              <span className="font-medium">{formatLessonTime(pendingRequest.new_starts_at)}</span>.
            </p>
          ) : (
            tutor && <RescheduleForm lessonId={id} tutorSlug={tutor.slug!} duration={duration} today={todayInWarsaw()} />
          )}
          <CancelForm
            lessonId={id}
            message={cancellation.message}
            severe={cancellation.kind === "late_cancel"}
            refundChoice={cancellation.kind === "refund" && lesson.price > 0 && !lesson.package_purchase_id && paymentMethod !== "wallet"}
          />
        </section>
      )}

      {note && (
        <section className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
          <h2 className="text-lg">Notatka z lekcji{note.progress ? ` · postęp ${note.progress}/5` : ""}</h2>
          {[
            ["Temat", note.topic],
            ["Co poszło dobrze", note.went_well],
            ["Nad czym pracować", note.to_improve],
            ["Zadanie domowe", note.homework],
          ]
            .filter(([, v]) => v)
            .map(([label, value]) => (
              <p key={label} className="whitespace-pre-line [overflow-wrap:anywhere]">
                <span className="text-muted-foreground">{label}: </span>
                {value}
              </p>
            ))}
        </section>
      )}

      {canReview && (
        <section className="flex flex-col gap-3 rounded-xl border p-4">
          <h2 className="text-lg">Jak oceniasz lekcję?</h2>
          <ReviewForm lessonId={id} />
        </section>
      )}
      {review && (
        <p className="text-muted-foreground text-sm">
          Twoja opinia: <span className="text-amber-500">{"★".repeat(review.rating)}</span> {review.text}
        </p>
      )}

      {canDispute && (
        <section className="flex flex-col gap-3 rounded-xl border p-4">
          <h2 className="text-lg">Coś poszło nie tak?</h2>
          <DisputeForm lessonId={id} deadline={formatLessonTime(new Date(disputeDeadline))} />
        </section>
      )}

      {(disputes ?? []).length > 0 && (
        <section className="rounded-xl border p-4 text-sm">
          <h2 className="text-lg">Zgłoszenie</h2>
          <p className="text-muted-foreground mt-1">
            {disputes![0].status === "open" ? "Sprawdzamy zgłoszenie." : "Rozpatrzone. Szczegóły wysłaliśmy e-mailem."}
          </p>
        </section>
      )}

      {isPayer && (
        <section className="text-muted-foreground flex flex-col gap-1 text-sm">
          <p>
            Cena: <span className="text-foreground">{formatPLN(lesson.price)}</span>
            {refunded > 0 && <> · zwrócono na kartę: <span className="text-foreground">{formatPLN(refunded)}</span></>}
            {creditedToWallet > 0 && (
              <>
                {" "}
                · zwrot na saldo: <span className="text-foreground">{formatPLN(creditedToWallet)}</span>
              </>
            )}
            {paymentMethod === "wallet" && " · zapłacono z salda"}
          </p>
          {lesson.booking?.pay_direct && (
            <p>Płacisz bezpośrednio korepetytorowi (gotówka, BLIK albo przelew). Sposób płatności ustalcie na czacie.</p>
          )}
        </section>
      )}
    </div>
  );
}
