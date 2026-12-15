import { CalendarPlus, CheckCircle2, Clock, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { paymentDeps } from "@/lib/booking/adapters";
import { applyCheckoutSession, type CheckoutResult } from "@/lib/booking/payment-events";
import { formatPLN } from "@/lib/money/split";
import { PAYER_ROLES } from "@/lib/roles";
import { getStripe } from "@/lib/stripe/server";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { lessonsCount } from "@/lib/plural";

export const metadata: Metadata = { title: "Rezerwacja", robots: { index: false } };

/**
 * Powrót ze Stripe Checkout. Nie czekamy na webhook: pobieramy sesję ze Stripe
 * i stosujemy ten sam, idempotentny kod co webhook (działa też lokalnie bez stripe listen).
 */
export default async function BookingSuccessPage({ searchParams }: PageProps<"/rezerwacja/sukces">) {
  const user = await requireRole(PAYER_ROLES);
  const { session_id: sessionId, rezerwacja } = await searchParams;
  const supabase = await createClient();

  let bookingId: string | null = typeof rezerwacja === "string" ? rezerwacja : null;
  let result: CheckoutResult | null = null;

  if (typeof sessionId === "string" && sessionId.startsWith("cs_")) {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    bookingId = session.metadata?.booking_id ?? session.client_reference_id;
    // sesja musi należeć do zalogowanego płacącego (RLS: bookings widzi tylko payer)
    const { data: own } = await supabase.from("bookings").select("id").eq("id", bookingId ?? "").maybeSingle();
    if (!own) notFound();
    result = await applyCheckoutSession(session, await paymentDeps());
  }
  if (!bookingId) notFound();

  const { data: booking } = await supabase
    .from("bookings")
    .select(
      "id, type, total_amount, status, series_payment, pay_direct, tutor:tutors(slug, display_name), offering:tutor_offerings(subject:subjects(name)), lessons(id, starts_at, ends_at, status, mode, address, meeting_url)",
    )
    .eq("id", bookingId)
    .eq("payer_id", user.id)
    .maybeSingle();
  if (!booking) notFound();

  const lessons = [...booking.lessons].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const lesson = lessons[0];
  const paidLessons = lessons.filter((l) => l.status === "confirmed").length;
  const confirmed = lesson?.status === "confirmed";
  const state = result?.state ?? (confirmed ? "confirmed" : "pending");

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-6">
      <Logo />
      {state === "confirmed" && confirmed ? (
        <div className="flex flex-col gap-2">
          <span className="bg-highlight text-ink mb-2 flex size-14 items-center justify-center rounded-full"><CheckCircle2 className="size-7" aria-hidden /></span>
          <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Lekcja zarezerwowana</h1>
          <p className="text-muted-foreground">
            {booking.pay_direct
              ? `Za lekcję (${formatPLN(booking.total_amount)}) płacisz bezpośrednio korepetytorowi. Sposób płatności ustalcie na czacie. `
              : booking.total_amount > 0
                ? `Zapłacono ${formatPLN(booking.total_amount)}. `
                : ""}
            Przed lekcją wyślemy Ci przypomnienie e-mailem.
          </p>
        </div>
      ) : state === "conflict" && booking.type === "package" ? (
        <div className="flex flex-col gap-2">
          <span className="bg-highlight text-ink mb-2 flex size-14 items-center justify-center rounded-full"><CheckCircle2 className="size-7" aria-hidden /></span>
          <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Pakiet aktywny</h1>
          <p className="text-muted-foreground">
            Płatność przyszła po czasie, a pierwszy termin zajął już ktoś inny. Pakiet jest opłacony w całości. Ta lekcja wróciła do pakietu, więc wybierz dla niej inny termin.
          </p>
        </div>
      ) : state === "conflict" ? (
        <div className="flex flex-col gap-2">
          <span className="bg-destructive/10 text-destructive mb-2 flex size-14 items-center justify-center rounded-full"><XCircle className="size-7" aria-hidden /></span>
          <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Ten termin zajął ktoś inny</h1>
          <p className="text-muted-foreground">
            Płatność przyszła po czasie, a termin był już zajęty. Zwróciliśmy całą kwotę. Pieniądze wrócą na Twoje konto w ciągu kilku dni roboczych.
          </p>
        </div>
      ) : state === "failed" || lesson?.status === "expired" ? (
        <div className="flex flex-col gap-2">
          <span className="bg-destructive/10 text-destructive mb-2 flex size-14 items-center justify-center rounded-full"><XCircle className="size-7" aria-hidden /></span>
          <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Płatność nie doszła do skutku</h1>
          <p className="text-muted-foreground">Termin jest znowu wolny. Możesz zarezerwować go jeszcze raz.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <span className="mb-2 flex size-14 items-center justify-center rounded-full bg-amber-100 text-amber-700"><Clock className="size-7" aria-hidden /></span>
          <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Czekamy na potwierdzenie płatności</h1>
          <p className="text-muted-foreground">
            Przy przelewie przez Przelewy24 bank potwierdza płatność z opóźnieniem. Do tego czasu trzymamy dla Ciebie termin. Odśwież stronę za chwilę.
          </p>
        </div>
      )}

      {lesson && (
        <section className="bg-card ring-foreground/[0.06] shadow-soft flex flex-col gap-1.5 rounded-3xl p-5 text-sm ring-1">
          <p className="font-medium">
            {booking.offering?.subject?.name ?? "Lekcja"} · {booking.tutor?.display_name}
            {booking.type === "trial" && " · lekcja próbna"}
          </p>
          {booking.type === "series" && (
            <p className="text-muted-foreground">
              Seria: {lessonsCount(lessons.length)} co tydzień
              {booking.series_payment === "weekly"
                ? ` · kolejne ${lessons.length - paidLessons} obciążymy z zapisanej karty 72 h przed lekcją`
                : " · opłacona z góry"}
            </p>
          )}
          {booking.type === "package" && (
            <p className="text-muted-foreground">Kolejne lekcje z pakietu zarezerwujesz na profilu korepetytora, już bez płacenia.</p>
          )}
          <p className="first-letter:uppercase">{formatLessonTime(lesson.starts_at)}</p>
          {confirmed && lesson.mode === "online" && (
            <p className="text-muted-foreground">Lekcja online. Link do lekcji pojawi się w panelu 10 minut przed startem.</p>
          )}
          {confirmed && lesson.address && <p className="text-muted-foreground">Adres: {lesson.address}</p>}
        </section>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        {confirmed && lesson && (
          <a href={`/api/lessons/${lesson.id}/ics`} className={buttonVariants({ variant: "outline" })}>
            <CalendarPlus aria-hidden /> Dodaj do kalendarza
          </a>
        )}
        {state === "failed" || state === "conflict" ? (
          <Link href={`/korepetytor/${booking.tutor?.slug}#terminy`} className={buttonVariants()}>
            Wybierz inny termin
          </Link>
        ) : (
          <Link href="/panel" className={buttonVariants()}>
            Moje lekcje
          </Link>
        )}
      </div>
    </div>
  );
}
