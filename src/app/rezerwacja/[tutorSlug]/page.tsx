import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Logo } from "@/components/logo";
import { TutorAvatar } from "@/components/tutor-avatar";
import { requireRole } from "@/lib/auth";
import { offeredDurations, packagePrice } from "@/lib/booking/pricing";
import { SERIES_WEEKS } from "@/lib/booking/series";
import { planSeries } from "@/lib/booking/start";
import { requestTime } from "@/lib/clock";
import { PAYER_ROLES } from "@/lib/roles";
import { getSettings } from "@/lib/settings";
import { stripeConfigured } from "@/lib/stripe/server";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { getTutorProfile } from "@/lib/tutors";
import { BookingForm } from "./booking-form";
import { walletBalance } from "@/lib/wallet";

export const metadata: Metadata = { title: "Rezerwacja", robots: { index: false } };

const paramsSchema = z.object({
  start: z.iso.datetime(),
  duration: z.coerce.number().pipe(z.union([z.literal(45), z.literal(60), z.literal(90)])),
});

export default async function BookingPage({ params, searchParams }: PageProps<"/rezerwacja/[tutorSlug]">) {
  const user = await requireRole(PAYER_ROLES);
  const { tutorSlug } = await params;
  const profile = await getTutorProfile(tutorSlug);
  if (!profile) notFound();

  const parsed = paramsSchema.safeParse(await searchParams);
  if (!parsed.success || Date.parse(parsed.data.start) <= requestTime()) redirect(`/korepetytor/${tutorSlug}#terminy`);
  const { start, duration } = parsed.data;

  const supabase = await createClient();
  const [{ data: students }, { data: trials }, { data: packages }, series] = await Promise.all([
    supabase.from("students").select("id, first_name, level").eq("parent_id", user.id).order("created_at"),
    supabase
      .from("bookings")
      .select("student_id")
      .eq("tutor_id", profile.tutor.id)
      .eq("type", "trial")
      .not("status", "in", "(cancelled,expired)"),
    // aktywne, opłacone pakiety u tego korepetytora na tę długość lekcji (RLS: tylko własne)
    supabase
      .from("package_purchases")
      .select("id, student_id, lessons_total, lessons_used, valid_until, booking:bookings!inner(offering_id, duration_min, status)")
      .eq("tutor_id", profile.tutor.id)
      .eq("status", "active")
      .eq("booking.status", "confirmed")
      .eq("booking.duration_min", duration)
      .gt("valid_until", start),
    // plan serii na maksymalną liczbę tygodni; formularz bierze z niego pierwsze N
    planSeries(profile.tutor.id, start, Math.max(...SERIES_WEEKS), duration),
  ]);

  const [balance, settings] = await Promise.all([walletBalance(user.id), getSettings()]);

  const offerings = profile.offerings
    .filter((o) => offeredDurations(o).includes(duration))
    .map((o) => ({
      id: o.id,
      subject: o.subject.name,
      modes: o.modes,
      price: o[`price_${duration}`]!,
      package4: packagePrice(o, duration, 4),
      package8: packagePrice(o, duration, 8),
    }));
  const available = new Set(series.available);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-6 sm:py-10">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href={`/korepetytor/${tutorSlug}`} className="text-muted-foreground hover:text-ink text-sm font-medium transition-colors">
          Wróć do profilu
        </Link>
      </header>

      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Rezerwacja lekcji</h1>

      <section className="bg-card ring-foreground/[0.06] shadow-soft flex items-center gap-4 rounded-3xl p-4 ring-1 sm:p-5">
        <TutorAvatar name={profile.tutor.display_name ?? ""} photoUrl={profile.tutor.photo_url} className="rounded-2xl" />
        <div className="flex flex-col gap-0.5">
          <p className="font-heading text-ink text-lg font-medium">{profile.tutor.display_name}</p>
          <p className="text-sm font-medium first-letter:uppercase">{formatLessonTime(start)}</p>
          <p className="text-muted-foreground text-xs">{duration} min · czas polski</p>
        </div>
      </section>

      {offerings.length === 0 ? (
        <p className="text-sm">
          Ten korepetytor nie prowadzi lekcji {duration}-minutowych.{" "}
          <Link href={`/korepetytor/${tutorSlug}#terminy`} className="underline">
            Wybierz inny termin
          </Link>
          .
        </p>
      ) : !students || students.length === 0 ? (
        <p className="text-sm">
          Najpierw dodaj profil dziecka, dla którego rezerwujesz lekcję.{" "}
          <Link href="/panel/dzieci" className="underline">
            Dodaj dziecko
          </Link>
          .
        </p>
      ) : (
        <BookingForm
          tutorSlug={tutorSlug}
          start={start}
          duration={duration}
          offerings={offerings}
          students={students}
          isParent={user.role === "parent"}
          trialPricePct={profile.tutor.trial_price_pct}
          trialUsedBy={(trials ?? []).map((t) => t.student_id)}
          cancellationWindowH={profile.tutor.cancellation_window_h ?? 24}
          paymentsEnabled={stripeConfigured()}
          directPayment={!settings.online_payments}
          seriesWeeks={[...SERIES_WEEKS]}
          seriesPlan={[...series.available, ...series.skipped]
            .sort()
            .map((s) => ({ start: s, label: formatLessonTime(s), free: available.has(s) }))}
          walletBalance={balance}
          packages={(packages ?? [])
            .filter((p) => p.lessons_used < p.lessons_total)
            .map((p) => ({
              id: p.id,
              studentId: p.student_id,
              offeringId: p.booking.offering_id!,
              left: p.lessons_total - p.lessons_used,
              total: p.lessons_total,
              validUntil: formatLessonTime(p.valid_until),
            }))}
        />
      )}
    </div>
  );
}
