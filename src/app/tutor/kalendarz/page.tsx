import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { todayInWarsaw } from "@/lib/availability";
import { requireRole } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { dayRanges, type ExceptionInput } from "@/lib/slots";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { addDays, minutesToHhmm, mondayOf, toWarsaw, warsawToUtc } from "@/lib/warsaw-time";
import { deleteExceptions } from "./actions";
import { ExceptionForm } from "./exception-form";
import { ExternalCalendars } from "./external-calendars";
import { IcalCard } from "./ical-card";

export const metadata: Metadata = { title: "Kalendarz" };

const dayFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", weekday: "long", day: "numeric", month: "short" });
const shortFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", day: "numeric", month: "short" });
const fmt = (date: string, f = dayFormat) => f.format(new Date(`${date}T12:00:00Z`));

const STATUS_LABELS: Record<string, string> = {
  held: "czeka na płatność",
  scheduled: "do opłacenia",
  confirmed: "potwierdzona",
  completed: "odbyta",
  cancelled: "odwołana",
};

export default async function TutorCalendarPage({ searchParams }: PageProps<"/tutor/kalendarz">) {
  const user = await requireRole(["tutor"]);
  const { tydzien } = await searchParams;
  const today = todayInWarsaw();
  const weekStart = mondayOf(typeof tydzien === "string" && /^\d{4}-\d{2}-\d{2}$/.test(tydzien) ? tydzien : today);
  const weekEnd = addDays(weekStart, 6);
  const supabase = await createClient();

  const [{ data: rules }, { data: exceptions }, { data: lessons }, { data: tutor }, { data: calendars }, { data: externalBusy }] = await Promise.all([
    supabase.from("availability_rules").select("weekday, start_time, end_time").eq("tutor_id", user.id),
    supabase
      .from("availability_exceptions")
      .select("id, date, type, start_time, end_time")
      .eq("tutor_id", user.id)
      .gte("date", weekStart < today ? weekStart : today)
      .order("date")
      .order("start_time"),
    supabase
      .from("lessons")
      .select("id, starts_at, ends_at, status, student:students(first_name)")
      .eq("tutor_id", user.id)
      .gte("starts_at", warsawToUtc(weekStart, 0)!.toISOString())
      .lt("starts_at", warsawToUtc(addDays(weekEnd, 1), 0)!.toISOString())
      .order("starts_at"),
    supabase.from("tutors").select("ical_token").eq("id", user.id).single(),
    supabase.from("tutor_external_calendars").select("id, label, last_synced_at, last_error, busy_count").eq("tutor_id", user.id).order("created_at"),
    supabase
      .from("external_busy")
      .select("starts_at, ends_at")
      .eq("tutor_id", user.id)
      .lt("starts_at", warsawToUtc(addDays(weekEnd, 1), 0)!.toISOString())
      .gt("ends_at", warsawToUtc(weekStart, 0)!.toISOString())
      .order("starts_at"),
  ]);

  // pusty tydzień, a lekcje są później? podpowiedź z linkiem do właściwego tygodnia
  const { data: nextLesson } =
    (lessons ?? []).length === 0
      ? await supabase
          .from("lessons")
          .select("starts_at")
          .eq("tutor_id", user.id)
          .in("status", ["confirmed", "scheduled", "held"])
          .gte("starts_at", warsawToUtc(addDays(weekEnd, 1), 0)!.toISOString())
          .order("starts_at")
          .limit(1)
          .maybeSingle()
      : { data: null };
  const nextLessonDate = nextLesson ? toWarsaw(new Date(nextLesson.starts_at)).date : null;

  const ruleInputs = (rules ?? []).map((r) => ({ weekday: r.weekday, start: r.start_time.slice(0, 5), end: r.end_time.slice(0, 5) }));
  const exceptionInputs: ExceptionInput[] = (exceptions ?? []).map((e) => ({
    date: e.date,
    type: e.type,
    start: e.start_time?.slice(0, 5) ?? null,
    end: e.end_time?.slice(0, 5) ?? null,
  }));
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Kalendarz</h1>
        <div className="flex gap-2">
          <Link href={`/tutor/kalendarz/dzien/${today}`} className={buttonVariants({ size: "sm" })}>
            Plan na dziś
          </Link>
          <Link href="/onboarding/tutor/4" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Edytuj grafik tygodniowy
          </Link>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/tutor/kalendarz?tydzien=${addDays(weekStart, -7)}`}
          className={buttonVariants({ variant: "outline", size: "icon-sm" })}
          aria-label="Poprzedni tydzień"
        >
          <ChevronLeft />
        </Link>
        <div className="text-center">
          <p className="text-sm font-medium">
            {fmt(weekStart, shortFormat)} – {fmt(weekEnd, shortFormat)}
          </p>
          {weekStart !== mondayOf(today) && (
            <Link href="/tutor/kalendarz" className="text-muted-foreground text-xs underline">
              wróć do bieżącego tygodnia
            </Link>
          )}
        </div>
        <Link
          href={`/tutor/kalendarz?tydzien=${addDays(weekStart, 7)}`}
          className={buttonVariants({ variant: "outline", size: "icon-sm" })}
          aria-label="Następny tydzień"
        >
          <ChevronRight />
        </Link>
      </div>

      {nextLessonDate && (
        <p className="bg-muted rounded-lg px-3 py-2 text-sm">
          W tym tygodniu nie masz lekcji. Najbliższa: {fmt(nextLessonDate)}.{" "}
          <Link href={`/tutor/kalendarz?tydzien=${mondayOf(nextLessonDate)}`} className="underline underline-offset-4">
            Pokaż ten tydzień
          </Link>
        </p>
      )}

      <ul className="flex flex-col divide-y rounded-xl border">
        {days.map((date) => {
          const ranges = dayRanges(date, ruleInputs, exceptionInputs);
          const dayExceptions = exceptionInputs.filter((e) => e.date === date);
          const isVacation = dayExceptions.some((e) => e.type === "blocked" && !e.start);
          const dayLessons = (lessons ?? []).filter((l) => toWarsaw(new Date(l.starts_at)).date === date);
          // zajętości z kalendarza korepetytora przycięte do tego dnia (czas polski)
          const dayStart = warsawToUtc(date, 0)!.getTime();
          const dayEnd = warsawToUtc(addDays(date, 1), 0)!.getTime();
          const dayBusy = (externalBusy ?? [])
            .map((b) => [Math.max(Date.parse(b.starts_at), dayStart), Math.min(Date.parse(b.ends_at), dayEnd)] as const)
            .filter(([s, e]) => e > s);
          return (
            <li key={date} className={cn("flex flex-col gap-2 px-4 py-3", date === today && "bg-muted/40")}>
              <Link href={`/tutor/kalendarz/dzien/${date}`} className="group flex items-center justify-between gap-2">
                <span className={cn("text-sm capitalize group-hover:underline", date === today && "font-semibold")}>
                  {fmt(date)}
                  {date === today && <span className="text-primary ml-1.5 text-xs normal-case">dziś</span>}
                </span>
                <span className="flex items-center gap-2">
                  {isVacation && <Badge variant="secondary">urlop</Badge>}
                  <span className="text-muted-foreground group-hover:text-foreground inline-flex items-center text-xs">
                    plan dnia <ChevronRight className="size-4" aria-hidden />
                  </span>
                </span>
              </Link>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {ranges.length === 0 && !isVacation && <span className="text-muted-foreground">brak dostępności</span>}
                {ranges.map(([s, e]) => (
                  <span key={s} className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">
                    {minutesToHhmm(s)}–{minutesToHhmm(e)}
                  </span>
                ))}
                {dayBusy.map(([s, e]) => (
                  <span key={`busy-${s}`} className="bg-muted text-muted-foreground rounded-full px-2 py-0.5">
                    zajęte w Twoim kalendarzu {e - s >= 86_400_000 ? "cały dzień" : `${toWarsaw(new Date(s)).time}–${e === dayEnd ? "24:00" : toWarsaw(new Date(e)).time}`}
                  </span>
                ))}
                {dayExceptions
                  .filter((e) => e.start)
                  .map((e) => (
                    <span
                      key={`${e.type}-${e.start}`}
                      className={cn(
                        "rounded-full px-2 py-0.5",
                        e.type === "blocked" ? "bg-destructive/10 text-destructive" : "bg-sky-500/10 text-sky-800 dark:text-sky-300",
                      )}
                    >
                      {e.type === "blocked" ? "zablokowane" : "dodatkowe"} {e.start}–{e.end}
                    </span>
                  ))}
              </div>
              {dayLessons.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {dayLessons.map((l) => (
                    <li key={l.id}>
                      <Link href={`/tutor/lekcje/${l.id}`} className="bg-primary/5 hover:bg-primary/10 flex items-center justify-between rounded-lg px-3 py-1.5 text-sm">
                      <span>
                        {toWarsaw(new Date(l.starts_at)).time}–{toWarsaw(new Date(l.ends_at)).time} ·{" "}
                        {l.student?.first_name ?? "uczeń"}
                      </span>
                      <span className="text-muted-foreground text-xs">{STATUS_LABELS[l.status] ?? l.status}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      <div className="grid gap-6 md:grid-cols-2">
        <ExceptionForm today={today} />
        <UpcomingExceptions
          exceptions={(exceptions ?? []).filter((e) => e.date >= today)}
        />
      </div>

      <ExternalCalendars
        calendars={(calendars ?? []).map((c) => ({
          id: c.id,
          label: c.label,
          lastSynced: c.last_synced_at ? formatLessonTime(c.last_synced_at) : null,
          lastError: c.last_error,
          busyCount: c.busy_count,
        }))}
      />

      {tutor && <IcalCard url={`${publicEnv().NEXT_PUBLIC_APP_URL}/api/ical/${tutor.ical_token}.ics`} />}
    </div>
  );
}

type ExceptionRow = { id: string; date: string; type: "blocked" | "extra"; start_time: string | null; end_time: string | null };

/** Nadchodzące wyjątki; kolejne dni urlopu łączymy w jeden wpis "urlop 1–7 lis". */
function UpcomingExceptions({ exceptions }: { exceptions: ExceptionRow[] }) {
  const items: { ids: string[]; label: string; kind: string }[] = [];
  for (const e of exceptions) {
    const last = items.at(-1);
    if (e.type === "blocked" && !e.start_time) {
      if (last?.kind === "urlop" && last.label.endsWith(`|${addDays(e.date, -1)}`)) {
        last.ids.push(e.id);
        last.label = `${last.label.split("|")[0]}|${e.date}`;
        continue;
      }
      items.push({ ids: [e.id], label: `${e.date}|${e.date}`, kind: "urlop" });
    } else {
      items.push({
        ids: [e.id],
        label: `${fmt(e.date, shortFormat)}, ${e.start_time?.slice(0, 5)}–${e.end_time?.slice(0, 5)}`,
        kind: e.type === "blocked" ? "blokada" : "dodatkowe godziny",
      });
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="font-medium">Nadchodzące zmiany</h2>
      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">Brak urlopów i zmian w grafiku.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => {
            const [from, to] = item.label.split("|");
            const label =
              item.kind === "urlop"
                ? from === to
                  ? fmt(from, shortFormat)
                  : `${fmt(from, shortFormat)} – ${fmt(to, shortFormat)}`
                : item.label;
            return (
              <li key={item.ids[0]} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  <span className="text-muted-foreground">{item.kind}:</span> {label}
                </span>
                <form action={deleteExceptions}>
                  <input type="hidden" name="ids" value={item.ids.join(",")} />
                  <button type="submit" className="text-muted-foreground hover:text-destructive text-xs underline">
                    usuń
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
