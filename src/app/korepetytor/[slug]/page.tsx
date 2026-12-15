import { BadgeCheck, Briefcase, CalendarClock, GraduationCap, MapPin, MessageCircle, Monitor, Sparkles, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicHeader } from "@/components/public-header";
import { SiteFooter } from "@/components/site-footer";
import { Rating, RatingDistribution } from "@/components/rating";
import { TutorAvatar } from "@/components/tutor-avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { levelLabel } from "@/lib/levels";
import { formatPLN } from "@/lib/money/split";
import { getAvailableSlots, LESSON_DURATIONS, todayInWarsaw } from "@/lib/availability";
import { MODES } from "@/lib/search-params";
import { trialLabel } from "@/lib/trial";
import { getTutorProfile, type Offering } from "@/lib/tutors";
import { openConversation } from "@/app/wiadomosci/actions";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { FavoriteButton } from "./favorite-button";
import { ReviewReport } from "./review-report";
import { SlotPicker } from "./slot-picker";

export async function generateMetadata({ params }: PageProps<"/korepetytor/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getTutorProfile(slug);
  if (!profile) return { title: "Nie znaleziono korepetytora" };
  const { tutor, offerings } = profile;
  const subjects = offerings.map((o) => o.subject.name).join(", ");
  const place = [tutor.city, tutor.district].filter(Boolean).join(", ");
  return {
    title: `${tutor.display_name}, korepetycje: ${subjects}${place ? `, ${place}` : ""}`,
    description: tutor.bio?.slice(0, 160) ?? `Korepetycje: ${subjects}. Rezerwacja i płatność online.`,
    alternates: { canonical: `/korepetytor/${tutor.slug}` },
  };
}

export default async function TutorProfilePage({ params, searchParams }: PageProps<"/korepetytor/[slug]">) {
  const { slug } = await params;
  const { zaproszenie } = await searchParams;
  const profile = await getTutorProfile(slug);
  if (!profile) notFound();
  const { tutor, offerings, reviews, ratingDistribution } = profile;
  const name = tutor.display_name ?? "";
  const cheapest = Math.min(...offerings.map(price60).filter((p): p is number => p != null));
  // długości lekcji, dla których korepetytor podał cenę w którejkolwiek ofercie
  const durations = LESSON_DURATIONS.filter((d) => offerings.some((o) => o[`price_${d}`] != null));
  const defaultDuration = durations.includes(60) ? 60 : (durations[0] ?? 60);
  const today = todayInWarsaw();
  const initialSlots = durations.length
    ? await getAvailableSlots(tutor.id, { durationMin: defaultDuration, fromDate: today, days: 7 })
    : null;
  // serduszko tylko dla zalogowanego rodzica / ucznia 18+
  const user = await getCurrentUser();
  const payer = user?.role === "parent" || user?.role === "adult_student";
  const saved = payer
    ? !!(await (await createClient()).from("favorite_tutors").select("tutor_id").eq("user_id", user!.id).eq("tutor_id", tutor.id).maybeSingle()).data
    : false;

  const direct = !(await getSettings()).online_payments;
  const priceFrom = Number.isFinite(cheapest) ? cheapest : null;
  const place = [tutor.city, tutor.district].filter(Boolean).join(", ");
  const subjects = [...new Set(offerings.map((o) => o.subject.name))];
  const modes = [...new Set(offerings.flatMap((o) => o.modes))].map((m) => MODES.find((x) => x.value === m)?.label).filter(Boolean);

  return (
    <>
      <PublicHeader />
      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 sm:px-6 md:pt-10 lg:pb-16">
        {(zaproszenie === "own" || zaproszenie === "marketplace") && (
          <p className="bg-secondary text-secondary-foreground mb-6 rounded-2xl px-4 py-3 text-sm">
            Zaproszenie przyjęte.{zaproszenie === "own" && !direct ? " Jako uczeń z zaproszenia płacisz niższą opłatę platformy." : ""} Wybierz termin pierwszej lekcji poniżej.
          </p>
        )}

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-14">
          <div className="flex min-w-0 flex-col gap-12">
            {/* Nagłówek profilu */}
            <section className="flex flex-col gap-6 sm:flex-row sm:items-start">
              <TutorAvatar
                name={name}
                photoUrl={tutor.photo_url}
                size="lg"
                className="size-24 rounded-3xl text-3xl sm:size-32 sm:text-4xl"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h1 className="text-4xl leading-[1.05] sm:text-5xl">{name}</h1>
                  {payer && <FavoriteButton tutorId={tutor.id} saved={saved} />}
                </div>
                {subjects.length > 0 && (
                  <p className="text-foreground/80 text-lg">
                    {subjects.join(", ")}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  <Rating avg={tutor.rating_avg} count={tutor.rating_count} />
                  {tutor.is_verified && (
                    <span className="text-primary inline-flex items-center gap-1 font-medium">
                      <BadgeCheck className="size-4" aria-hidden /> Zweryfikowany
                    </span>
                  )}
                  {tutor.is_super && (
                    <span className="bg-highlight text-highlight-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium">
                      <Sparkles className="size-3" aria-hidden /> Superkorepetytor
                    </span>
                  )}
                </div>
                <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {place && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-4" aria-hidden />
                      {place}
                      {tutor.travel_radius_km ? `, dojazd do ${tutor.travel_radius_km} km` : ""}
                    </span>
                  )}
                  {modes.length > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <Monitor className="size-4" aria-hidden />
                      {modes.join(", ")}
                    </span>
                  )}
                </div>
              </div>
            </section>

            {tutor.bio && (
              <Section title="O mnie">
                <p className="text-foreground/90 text-[1.05rem] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{tutor.bio}</p>
              </Section>
            )}

            {(tutor.education || tutor.experience) && (
              <Section title="Wykształcenie i doświadczenie">
                <dl className="grid gap-3 sm:grid-cols-2">
                  {tutor.education && (
                    <div className="bg-card ring-foreground/[0.06] rounded-2xl p-5 ring-1">
                      <dt className="text-muted-foreground mb-1.5 inline-flex items-center gap-2 text-sm font-medium">
                        <GraduationCap className="size-4" aria-hidden /> Wykształcenie
                      </dt>
                      <dd className="whitespace-pre-line [overflow-wrap:anywhere]">{tutor.education}</dd>
                    </div>
                  )}
                  {tutor.experience && (
                    <div className="bg-card ring-foreground/[0.06] rounded-2xl p-5 ring-1">
                      <dt className="text-muted-foreground mb-1.5 inline-flex items-center gap-2 text-sm font-medium">
                        <Briefcase className="size-4" aria-hidden /> Doświadczenie
                      </dt>
                      <dd className="whitespace-pre-line [overflow-wrap:anywhere]">{tutor.experience}</dd>
                    </div>
                  )}
                </dl>
              </Section>
            )}

            {tutor.video_url && youtubeId(tutor.video_url) && (
              <Section title="Wideo powitalne">
                <div className="aspect-video overflow-hidden rounded-3xl">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${youtubeId(tutor.video_url)}`}
                    title={`Wideo: ${name}`}
                    loading="lazy"
                    allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="size-full"
                  />
                </div>
              </Section>
            )}

            <Section title="Cennik">
              <ul className="flex flex-col gap-3">
                {offerings.map((o) => (
                  <li key={o.id}>
                    <OfferingCard offering={o} trialPct={tutor.trial_price_pct} showPackages={!direct} />
                  </li>
                ))}
              </ul>
            </Section>

            <Section title="Wolne terminy" id="terminy">
              <div className="bg-card ring-foreground/[0.06] shadow-soft rounded-3xl p-4 ring-1 sm:p-6">
                {durations.length > 0 && initialSlots ? (
                  <SlotPicker slug={slug} durations={durations} today={today} initial={{ duration: defaultDuration, days: initialSlots }} />
                ) : (
                  <p className="text-muted-foreground text-sm">Korepetytor nie dodał jeszcze grafiku.</p>
                )}
              </div>
            </Section>

            <Section title="Opinie" aside={tutor.rating_count ? <Rating avg={tutor.rating_avg} count={tutor.rating_count} /> : null}>
              {reviews.length === 0 ? (
                <p className="text-muted-foreground bg-card rounded-2xl border border-dashed p-6 text-sm">
                  Nie ma jeszcze opinii. Opinię może wystawić tylko osoba, która odbyła lekcję.
                </p>
              ) : (
                <div className="flex flex-col gap-6">
                  <RatingDistribution counts={ratingDistribution} />
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {reviews.map((r) => (
                      <li key={r.id} className="bg-card ring-foreground/[0.06] flex flex-col gap-2 rounded-2xl p-5 text-sm ring-1">
                        <div className="flex items-center gap-2">
                          <span className="text-amber-500 tracking-tight" aria-label={`${r.rating} na 5`}>
                            {"★".repeat(r.rating)}
                            <span className="text-muted-foreground/30">{"★".repeat(5 - r.rating)}</span>
                          </span>
                          <span className="text-muted-foreground text-xs">{formatReviewDate(r.created_at)}</span>
                          <span className="ml-auto">
                            <ReviewReport reviewId={r.id} />
                          </span>
                        </div>
                        {r.text && <p className="leading-relaxed [overflow-wrap:anywhere]">{r.text}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>
          </div>

          {/* Karta rezerwacji */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="bg-card ring-foreground/[0.07] shadow-lift flex flex-col gap-5 rounded-3xl p-6 ring-1">
              <div>
                <p className="text-muted-foreground text-sm">Cena za 60 min</p>
                <p className="font-heading text-ink text-4xl font-medium tracking-tight">
                  <span className="text-muted-foreground mr-1.5 text-lg font-normal">od</span>
                  {formatPLN(priceFrom ?? 0)}
                </p>
              </div>
              {tutor.trial_price_pct != null && (
                <p className="bg-highlight/60 text-highlight-foreground rounded-xl px-3 py-2 text-sm font-medium">
                  {trialLabel(tutor.trial_price_pct, priceFrom)}
                </p>
              )}
              <div className="flex flex-col gap-2">
                <a href="#terminy" className={buttonVariants({ size: "lg" })}>
                  Wybierz termin
                </a>
                <form action={openConversation}>
                  <input type="hidden" name="tutorId" value={tutor.id} />
                  <Button type="submit" variant="outline" size="lg" className="w-full">
                    <MessageCircle aria-hidden /> Napisz wiadomość
                  </Button>
                </form>
              </div>
              <ul className="text-muted-foreground flex flex-col gap-2.5 border-t pt-4 text-sm">
                <li className="flex items-start gap-2.5">
                  <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Bezpłatne odwołanie do {tutor.cancellation_window_h} h przed lekcją.
                </li>
                <li className="flex items-start gap-2.5">
                  <Wallet className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {direct
                    ? "Za lekcję płacisz bezpośrednio korepetytorowi."
                    : "Płacisz z góry BLIK-iem, przelewem albo kartą. Korepetytor dostaje pieniądze dopiero po lekcji."}
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>

      {/* Pasek rezerwacji na telefonie */}
      <div className="bg-background/90 fixed inset-x-0 bottom-0 z-20 border-t px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="leading-tight">
            <p className="font-heading text-ink text-xl font-medium">{formatPLN(priceFrom ?? 0)}</p>
            <p className="text-muted-foreground text-xs">od, za 60 min</p>
          </div>
          <a href="#terminy" className={buttonVariants({ size: "lg" })}>
            Wybierz termin
          </a>
        </div>
      </div>
      <SiteFooter />
    </>
  );
}

function Section({ title, id, aside, children }: { title: string; id?: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function price60(o: Offering): number | null {
  if (o.price_60) return o.price_60;
  if (o.price_45) return Math.round((o.price_45 * 60) / 45);
  if (o.price_90) return Math.round((o.price_90 * 60) / 90);
  return null;
}

function OfferingCard({ offering: o, trialPct, showPackages }: { offering: Offering; trialPct: number | null; showPackages: boolean }) {
  const prices = [
    { minutes: 45, price: o.price_45 },
    { minutes: 60, price: o.price_60 },
    { minutes: 90, price: o.price_90 },
  ].filter((p): p is { minutes: number; price: number } => p.price != null);
  const base60 = price60(o);
  return (
    <div className="bg-card ring-foreground/[0.06] flex flex-col gap-4 rounded-2xl p-5 ring-1 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="text-lg leading-tight">{o.subject.name}</h3>
        <p className="text-muted-foreground text-sm">
          {o.levels.map(levelLabel).join(", ")}
          {o.modes.length > 0 && ` · ${o.modes.map((m) => MODES.find((x) => x.value === m)?.label).join(", ")}`}
        </p>
        {base60 && showPackages && (
          <p className="text-muted-foreground text-xs">
            Pakiet 4 lekcji −{o.package4_discount_pct}%, pakiet 8 lekcji −{o.package8_discount_pct}%
            {trialPct != null && trialPct > 0 && ` · lekcja próbna ${formatPLN(Math.round((base60 * trialPct) / 100))}`}
          </p>
        )}
      </div>
      <ul className="flex shrink-0 flex-wrap gap-2">
        {prices.map((p) => (
          <li key={p.minutes} className="bg-muted flex flex-col items-center rounded-xl px-3.5 py-2 leading-tight">
            <span className="text-muted-foreground text-xs">{p.minutes} min</span>
            <span className="text-ink font-semibold tabular-nums">{formatPLN(p.price)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** ID filmu z linku YouTube (watch?v=, youtu.be/, shorts/) — do osadzenia w trybie nocookie. */
function youtubeId(url: string): string | null {
  const match = url.match(/(?:v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return match?.[1] ?? null;
}

function formatReviewDate(iso: string): string {
  return new Intl.DateTimeFormat("pl-PL", { month: "long", year: "numeric", timeZone: "Europe/Warsaw" }).format(new Date(iso));
}
