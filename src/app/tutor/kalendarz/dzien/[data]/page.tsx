import { BookOpen, ChevronLeft, ChevronRight, ExternalLink, House, MapPin, MessageCircle, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { openLessonConversation } from "@/app/wiadomosci/actions";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { requestTime } from "@/lib/clock";
import { getDayPlan, isPlanDate } from "@/lib/day-plan";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { addDays, minutesToHhmm, mondayOf } from "@/lib/warsaw-time";

export const metadata: Metadata = { title: "Plan dnia" };

const HOUR_PX = 64;
const titleFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const weekdayShort = new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", weekday: "short" });
const at = (date: string) => new Date(`${date}T12:00:00Z`);

/** Plan jednego dnia jak w kalendarzu: oś godzin z lekcjami, a obok szczegóły każdej lekcji (logika w src/lib/day-plan.ts). */
export default async function TutorDayPage({ params }: PageProps<"/tutor/kalendarz/dzien/[data]">) {
  const user = await requireRole(["tutor"]);
  const { data: date } = await params;
  if (!isPlanDate(date)) notFound();

  const plan = await getDayPlan(await createClient(), user.id, date, requestTime());
  const { today, firstHour, lastHour } = plan;
  const hours = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i);
  const top = (minutes: number) => ((minutes - firstHour * 60) / 60) * HOUR_PX;
  const height = (s: number, e: number) => Math.max(((e - s) / 60) * HOUR_PX, 18);
  const count = plan.lessons.length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/tutor/kalendarz?tydzien=${mondayOf(date)}`} className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
          <ChevronLeft className="size-4" aria-hidden /> Tydzień
        </Link>
        {date !== today && (
          <Link href={`/tutor/kalendarz/dzien/${today}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Dziś
          </Link>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Link href={`/tutor/kalendarz/dzien/${addDays(date, -1)}`} className={buttonVariants({ variant: "outline", size: "icon-sm" })} aria-label="Poprzedni dzień">
          <ChevronLeft />
        </Link>
        <div className="text-center">
          <h1 className="text-2xl leading-tight first-letter:uppercase">{titleFormat.format(at(date))}</h1>
          <p className="text-muted-foreground text-sm">
            {count === 0 ? "Brak lekcji" : `${count} ${count === 1 ? "lekcja" : count < 5 ? "lekcje" : "lekcji"}`}
            {plan.isVacation && " · urlop"}
          </p>
        </div>
        <Link href={`/tutor/kalendarz/dzien/${addDays(date, 1)}`} className={buttonVariants({ variant: "outline", size: "icon-sm" })} aria-label="Następny dzień">
          <ChevronRight />
        </Link>
      </div>

      {/* pasek tygodnia jak w kalendarzu w telefonie: kropka = są lekcje */}
      <nav className="grid grid-cols-7 gap-1" aria-label="Dni tygodnia">
        {plan.week.map(({ date: d, hasLessons }) => (
          <Link
            key={d}
            href={`/tutor/kalendarz/dzien/${d}`}
            aria-current={d === date ? "date" : undefined}
            className={cn(
              "flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-xs",
              d === date ? "bg-primary text-primary-foreground" : "hover:bg-muted",
              d === today && d !== date && "text-primary font-semibold",
            )}
          >
            <span className="capitalize">{weekdayShort.format(at(d)).replace(".", "")}</span>
            <span className="text-base leading-none font-medium">{Number(d.slice(8))}</span>
            <span className={cn("size-1.5 rounded-full", hasLessons ? (d === date ? "bg-primary-foreground" : "bg-primary") : "bg-transparent")} />
          </Link>
        ))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="Oś czasu" className="rounded-xl border p-2">
          <div className="relative" style={{ height: hours.length * HOUR_PX }}>
            {hours.map((h) => (
              <div key={h} className="absolute inset-x-0 flex border-t" style={{ top: top(h * 60) }}>
                <span className="text-muted-foreground bg-background -mt-2 w-11 pr-2 text-right text-[11px]">{minutesToHhmm(h * 60)}</span>
              </div>
            ))}
            <div className="absolute inset-y-0 right-0 left-12">
              {plan.available.map(([s, e]) => (
                <div key={`a-${s}`} className="absolute inset-x-0 rounded-md bg-emerald-500/10" style={{ top: top(s), height: height(s, e) }}>
                  <span className="px-1.5 text-[10px] text-emerald-800 dark:text-emerald-300">dostępny</span>
                </div>
              ))}
              {plan.blocked.map(([s, e]) => (
                <div key={`b-${s}`} className="bg-destructive/10 absolute inset-x-0 rounded-md" style={{ top: top(s), height: height(s, e) }}>
                  <span className="text-destructive px-1.5 text-[10px]">zablokowane</span>
                </div>
              ))}
              {plan.busy.map(([s, e]) => (
                <div
                  key={`c-${s}`}
                  className="text-muted-foreground absolute right-0 left-1/2 rounded-md border border-dashed bg-[repeating-linear-gradient(45deg,transparent,transparent_6px,var(--muted)_6px,var(--muted)_12px)]"
                  style={{ top: top(s), height: height(s, e) }}
                >
                  <span className="bg-background/80 px-1.5 text-[10px]">Twój kalendarz</span>
                </div>
              ))}
              {plan.lessons.map((l) => (
                <a
                  key={l.id}
                  href={`#lekcja-${l.id}`}
                  className={cn(
                    "border-primary absolute inset-x-1 flex flex-col overflow-hidden rounded-lg border-l-4 px-2 py-1 text-xs shadow-sm",
                    l.solid ? "bg-primary text-primary-foreground" : "bg-primary/15 border-dashed",
                  )}
                  style={{ top: top(l.startMin), height: height(l.startMin, l.endMin) }}
                >
                  <span className="font-medium">
                    {l.start}–{l.end} · {l.studentName}
                  </span>
                  <span className="truncate opacity-90">
                    {l.subject} · {l.mode === "online" ? "online" : l.mode === "at_tutor" ? "u Ciebie" : (l.place ?? "u ucznia")}
                  </span>
                </a>
              ))}
              {plan.nowMinutes !== null && plan.nowMinutes >= firstHour * 60 && plan.nowMinutes <= lastHour * 60 && (
                <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: top(plan.nowMinutes) }}>
                  <span className="-ml-1 size-2.5 rounded-full bg-red-500" />
                  <span className="h-0.5 flex-1 bg-red-500" />
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3" aria-label="Lekcje tego dnia">
          {count === 0 && (
            <div className="text-muted-foreground rounded-xl border p-4 text-sm">
              {plan.isVacation
                ? "Masz tego dnia urlop."
                : plan.available.length
                  ? "Nikt jeszcze nie zarezerwował lekcji na ten dzień."
                  : "Tego dnia nie przyjmujesz rezerwacji."}
            </div>
          )}
          {plan.lessons.map((l) => (
            <article key={l.id} id={`lekcja-${l.id}`} className="flex scroll-mt-20 flex-col gap-3 rounded-xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-lg font-semibold">
                  {l.start}–{l.end}
                </p>
                <Badge variant={l.statusTone}>{l.statusLabel}</Badge>
              </div>

              <div className="flex flex-col gap-0.5">
                <p className="font-medium">
                  {l.subject} · {l.studentName}
                </p>
                {l.level && <p className="text-muted-foreground text-sm">{l.level}</p>}
              </div>

              <div className="flex items-start gap-2 text-sm">
                {l.mode === "online" ? (
                  <>
                    <Video className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>Online{l.joinOpensLater ? ". Link do lekcji otworzy się 10 minut przed startem." : ""}</span>
                  </>
                ) : (
                  <>
                    {l.mode === "at_tutor" ? (
                      <House className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                    ) : (
                      <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                    )}
                    <span className="flex flex-col">
                      <span>
                        {l.mode === "at_tutor" ? "U Ciebie" : "U ucznia"}
                        {l.place ? `: ${l.place}` : ", adres pojawi się po opłaceniu"}
                      </span>
                      {l.mapsUrl && (
                        <a href={l.mapsUrl} target="_blank" rel="noreferrer" className="text-primary inline-flex items-center gap-1 text-xs underline underline-offset-4">
                          Pokaż na mapie <ExternalLink className="size-3" aria-hidden />
                        </a>
                      )}
                    </span>
                  </>
                )}
              </div>

              {l.prep.length > 0 && (
                <div className="bg-muted/50 flex flex-col gap-2 rounded-lg p-3 text-sm">
                  <p className="inline-flex items-center gap-1.5 font-medium">
                    <BookOpen className="size-4" aria-hidden /> Co przerobić
                  </p>
                  {l.prep.map((p) => (
                    <p key={p.label} className="[overflow-wrap:anywhere] whitespace-pre-line">
                      <span className="text-muted-foreground">{p.label}: </span>
                      {p.text}
                    </p>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {l.meetingUrl && (
                  <a href={l.meetingUrl} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}>
                    <Video aria-hidden /> Dołącz
                  </a>
                )}
                <Link href={`/tutor/lekcje/${l.id}`} className={buttonVariants({ variant: l.meetingUrl ? "outline" : "default", size: "sm" })}>
                  Szczegóły i notatka
                </Link>
                <form action={openLessonConversation}>
                  <input type="hidden" name="lessonId" value={l.id} />
                  <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
                    <MessageCircle aria-hidden /> Napisz
                  </button>
                </form>
                <Link href={`/tutor/uczniowie/${l.studentId}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  Karta ucznia
                </Link>
              </div>
            </article>
          ))}

          {plan.other.length > 0 && (
            <div className="flex flex-col gap-1 rounded-xl border p-4 text-sm">
              <p className="text-muted-foreground">Odwołane i nieopłacone</p>
              {plan.other.map((l) => (
                <Link key={l.id} href={`/tutor/lekcje/${l.id}`} className="text-muted-foreground flex justify-between gap-2 line-through hover:underline">
                  <span>
                    {l.start} · {l.studentName}
                  </span>
                  <span className="no-underline">{l.statusLabel}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
