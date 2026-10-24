import { BadgeCheck, CalendarClock, MapPin, MessageCircle, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicHeader } from "@/components/public-header";
import { Rating, RatingDistribution } from "@/components/rating";
import { TutorAvatar } from "@/components/tutor-avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { levelLabel } from "@/lib/levels";
import { formatPLN } from "@/lib/money/split";
import { getAvailableSlots, LESSON_DURATIONS, todayInWarsaw } from "@/lib/availability";
import { MODES } from "@/lib/search-params";
import { trialLabel } from "@/lib/trial";
import { getTutorProfile, type Offering } from "@/lib/tutors";
import { openConversation } from "@/app/wiadomosci/actions";
import { getCurrentUser } from "@/lib/auth";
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

  return (
    <>
      <PublicHeader />
      <main className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-6 md:grid-cols-[1fr_300px] md:gap-8">
        <div className="flex min-w-0 flex-col gap-6">
          {(zaproszenie === "own" || zaproszenie === "marketplace") && (
            <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">
              Zaproszenie przyjęte.{zaproszenie === "own" ? " Jako uczeń z zaproszenia płacisz niższą opłatę platformy." : ""} Wybierz termin pierwszej lekcji poniżej.
            </p>
          )}
          <section className="flex items-start gap-4">
            <TutorAvatar name={name} photoUrl={tutor.photo_url} size="lg" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h1 className="text-2xl font-semibold">{name}</h1>
                {payer && <FavoriteButton tutorId={tutor.id} saved={saved} />}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tutor.is_verified && (
                  <Badge variant="secondary" className="gap-1">
                    <BadgeCheck className="size-3" aria-hidden /> Zweryfikowany
                  </Badge>
                )}
                {tutor.is_super && (
                  <Badge variant="secondary" className="gap-1">
                    <Sparkles className="size-3" aria-hidden /> Superkorepetytor
                  </Badge>
                )}
              </div>
              <Rating avg={tutor.rating_avg} count={tutor.rating_count} />
              {tutor.city && (
                <p className="text-muted-foreground inline-flex items-center gap-1 text-sm">
                  <MapPin className="size-4" aria-hidden />
                  {[tutor.city, tutor.district].filter(Boolean).join(", ")}
                  {tutor.travel_radius_km ? ` · dojazd do ${tutor.travel_radius_km} km` : ""}
                </p>
              )}
            </div>
          </section>

          {tutor.bio && (
            <Section title="O mnie">
              <p className="text-sm leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{tutor.bio}</p>
            </Section>
          )}

          {(tutor.education || tutor.experience) && (
            <Section title="Wykształcenie i doświadczenie">
              <dl className="flex flex-col gap-3 text-sm">
                {tutor.education && (
                  <div>
                    <dt className="text-muted-foreground">Wykształcenie</dt>
                    <dd className="whitespace-pre-line [overflow-wrap:anywhere]">{tutor.education}</dd>
                  </div>
                )}
                {tutor.experience && (
                  <div>
                    <dt className="text-muted-foreground">Doświadczenie</dt>
                    <dd className="whitespace-pre-line [overflow-wrap:anywhere]">{tutor.experience}</dd>
                  </div>
                )}
              </dl>
            </Section>
          )}

          {tutor.video_url && youtubeId(tutor.video_url) && (
            <Section title="Wideo powitalne">
              <div className="aspect-video overflow-hidden rounded-xl border">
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
                  <OfferingCard offering={o} trialPct={tutor.trial_price_pct} />
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Wolne terminy" id="terminy">
            {durations.length > 0 && initialSlots ? (
              <SlotPicker slug={slug} durations={durations} today={today} initial={{ duration: defaultDuration, days: initialSlots }} />
            ) : (
              <p className="text-muted-foreground text-sm">Korepetytor nie dodał jeszcze grafiku.</p>
            )}
          </Section>

          <Section title="Opinie">
            {reviews.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Nie ma jeszcze opinii. Opinię może wystawić tylko osoba, która odbyła i opłaciła lekcję.
              </p>
            ) : (
              <div className="flex flex-col gap-5">
                <RatingDistribution counts={ratingDistribution} />
                <ul className="flex flex-col divide-y">
                  {reviews.map((r) => (
                    <li key={r.id} className="flex flex-col gap-1 py-3 text-sm first:pt-0">
                      <div className="flex items-center gap-2">
                        <span className="text-amber-500" aria-label={`${r.rating} na 5`}>
                          {"★".repeat(r.rating)}
                          <span className="text-muted-foreground/40">{"★".repeat(5 - r.rating)}</span>
                        </span>
                        <span className="text-muted-foreground text-xs">{formatReviewDate(r.created_at)}</span>
                        <span className="ml-auto">
                          <ReviewReport reviewId={r.id} />
                        </span>
                      </div>
                      {r.text && <p className="[overflow-wrap:anywhere]">{r.text}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Section>
        </div>

        <aside className="md:sticky md:top-20 md:self-start">
          <Card>
            <CardHeader>
              <CardDescription>Cena za 60 min</CardDescription>
              <CardTitle className="text-2xl">od {formatPLN(Number.isFinite(cheapest) ? cheapest : 0)}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              {tutor.trial_price_pct != null && (
                <p className="text-emerald-700 dark:text-emerald-400">
                  {trialLabel(tutor.trial_price_pct, Number.isFinite(cheapest) ? cheapest : null)}
                </p>
              )}
              <p className="text-muted-foreground inline-flex items-start gap-2">
                <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden />
                Bezpłatne odwołanie do {tutor.cancellation_window_h} h przed lekcją. Później lekcja przepada.
              </p>
              <a href="#terminy" className={buttonVariants({ size: "lg" })}>
                Wybierz termin
              </a>
              <form action={openConversation}>
                <input type="hidden" name="tutorId" value={tutor.id} />
                <Button type="submit" variant="outline" className="w-full">
                  <MessageCircle aria-hidden /> Napisz wiadomość
                </Button>
              </form>
              <p className="text-muted-foreground text-xs">Płacisz z góry BLIK-iem, przelewem albo kartą. Korepetytor dostaje pieniądze dopiero po lekcji.</p>
            </CardContent>
          </Card>
        </aside>
      </main>
    </>
  );
}

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-20 flex-col gap-3">
      <h2 className="font-semibold">{title}</h2>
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

function OfferingCard({ offering: o, trialPct }: { offering: Offering; trialPct: number | null }) {
  const prices = [
    { minutes: 45, price: o.price_45 },
    { minutes: 60, price: o.price_60 },
    { minutes: 90, price: o.price_90 },
  ].filter((p): p is { minutes: number; price: number } => p.price != null);
  const base60 = price60(o);
  return (
    <div className="rounded-xl border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium">{o.subject.name}</h3>
        <span className="text-muted-foreground text-xs">
          {o.modes.map((m) => MODES.find((x) => x.value === m)?.label).join(" · ")}
        </span>
      </div>
      <p className="text-muted-foreground mt-1 text-xs">{o.levels.map(levelLabel).join(", ")}</p>
      <ul className="mt-3 flex flex-wrap gap-2 text-sm">
        {prices.map((p) => (
          <li key={p.minutes} className="bg-muted rounded-lg px-2.5 py-1">
            {p.minutes} min · <span className="font-medium">{formatPLN(p.price)}</span>
          </li>
        ))}
      </ul>
      {base60 && (
        <p className="text-muted-foreground mt-2 text-xs">
          Pakiet 4 lekcji −{o.package4_discount_pct}%, pakiet 8 lekcji −{o.package8_discount_pct}% (60 min: 8 ×{" "}
          {formatPLN(Math.round((base60 * (100 - o.package8_discount_pct)) / 100))})
          {trialPct != null && trialPct > 0 && ` · lekcja próbna ${formatPLN(Math.round((base60 * trialPct) / 100))}`}
        </p>
      )}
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
