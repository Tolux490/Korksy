import { BookOpen, ChevronLeft, ChevronRight, ExternalLink, House, MapPin, MessageCircle, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { openLessonConversation } from "@/app/wiadomosci/actions";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { todayInWarsaw } from "@/lib/availability";
import { requireRole } from "@/lib/auth";
import { requestTime } from "@/lib/clock";
import { lessonStatus } from "@/lib/lesson-status";
import { levelLabel } from "@/lib/levels";
import { dayRanges, type ExceptionInput } from "@/lib/slots";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { addDays, minutesToHhmm, mondayOf, toWarsaw, warsawToUtc } from "@/lib/warsaw-time";

export const metadata: Metadata = { title: "Plan dnia" };

const HOUR_PX = 64;
const titleFormat = new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const weekdayShort = new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", weekday: "short" });
const at = (date: string) => new Date(`${date}T12:00:00Z`);

/** Lekcje, które zajmują miejsce w planie dnia (odwołane i nieopłacone pokazujemy osobno). */
const ACTIVE = ["held", "scheduled", "confirmed", "completed", "paid_out", "disputed"] as const;

const LESSON_FIELDS =
  "id, student_id, starts_at, ends_at, status, mode, address, meeting_url, student:students(first_name, level, goals, notes), booking:bookings!lessons_booking_id_fkey(notes, offering:tutor_offerings(subject:subjects(name)))";

type Note = { topic: string | null; homework: string | null; to_improve: string | null } | null;
const one = <T,>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? (value[0] ?? null) : (value ?? null));

/** Plan jednego dnia jak w kalendarzu: oś godzin z lekcjami, a pod nią szczegóły każdej lekcji. */
export default async function TutorDayPage({ params }: PageProps<"/tutor/kalendarz/dzien/[data]">) {
  const user = await requireRole(["tutor"]);
  const { data: date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !warsawToUtc(date, 0)) notFound();

  const today = todayInWarsaw();
  const dayStart = warsawToUtc(date, 0)!;
  const dayEnd = warsawToUtc(addDays(date, 1), 0)!;
  const weekStart = mondayOf(date);
  const supabase = await createClient();

  const [{ data: rules }, { data: exceptions }, { data: lessons }, { data: busy }, { data: tutor }, { data: weekLessons }] = await Promise.all([
    supabase.from("availability_rules").select("weekday, start_time, end_time").eq("tutor_id", user.id),
    supabase.from("availability_exceptions").select("date, type, start_time, end_time").eq("tutor_id", user.id).eq("date", date),
    supabase
      .from("lessons")
      .select(LESSON_FIELDS)
      .eq("tutor_id", user.id)
      .gte("starts_at", dayStart.toISOString())
      .lt("starts_at", dayEnd.toISOString())
      .order("starts_at"),
    supabase
      .from("external_busy")
      .select("starts_at, ends_at")
      .eq("tutor_id", user.id)
      .lt("starts_at", dayEnd.toISOString())
      .gt("ends_at", dayStart.toISOString()),
    supabase.from("tutors").select("address").eq("id", user.id).single(),
    supabase
      .from("lessons")
      .select("starts_at")
      .eq("tutor_id", user.id)
      .in("status", ACTIVE)
      .gte("starts_at", warsawToUtc(weekStart, 0)!.toISOString())
      .lt("starts_at", warsawToUtc(addDays(weekStart, 7), 0)!.toISOString()),
  ]);

  const active = (lessons ?? []).filter((l) => (ACTIVE as readonly string[]).includes(l.status));
  const other = (lessons ?? []).filter((l) => !(ACTIVE as readonly string[]).includes(l.status));

  // ostatnia notatka z każdym uczniem tego dnia: temat, praca domowa, co poprawić
  const studentIds = [...new Set(active.map((l) => l.student_id))];
  const { data: previous } = studentIds.length
    ? await supabase
        .from("lessons")
        .select("student_id, starts_at, note:lesson_notes(topic, homework, to_improve), private:lesson_private_notes(body)")
        .eq("tutor_id", user.id)
        .in("student_id", studentIds)
        .in("status", ["completed", "paid_out"])
        .lt("starts_at", dayStart.toISOString())
        .order("starts_at", { ascending: false })
        .limit(60)
    : { data: [] };
  const lastNote = new Map<string, { date: string; note: Note; privateNote: string | null }>();
  for (const p of previous ?? []) {
    const note = one(p.note) as Note;
    const privateNote = one(p.private)?.body ?? null;
    if (!lastNote.has(p.student_id) && (note || privateNote)) {
      lastNote.set(p.student_id, { date: toWarsaw(new Date(p.starts_at)).date, note, privateNote });
    }
  }

  // warstwy osi czasu w minutach od północy (czas polski)
  const exceptionInputs: ExceptionInput[] = (exceptions ?? []).map((e) => ({
    date: e.date,
    type: e.type,
    start: e.start_time?.slice(0, 5) ?? null,
    end: e.end_time?.slice(0, 5) ?? null,
  }));
  const ruleInputs = (rules ?? []).map((r) => ({ weekday: r.weekday, start: r.start_time.slice(0, 5), end: r.end_time.slice(0, 5) }));
  const available = dayRanges(date, ruleInputs, exceptionInputs);
  const isVacation = exceptionInputs.some((e) => e.type === "blocked" && !e.start);
  const blocked = exceptionInputs
    .filter((e) => e.type === "blocked" && e.start && e.end)
    .map((e) => [Number(e.start!.slice(0, 2)) * 60 + Number(e.start!.slice(3)), Number(e.end!.slice(0, 2)) * 60 + Number(e.end!.slice(3))] as const);
  const minuteOf = (iso: string, end = false) => {
    const t = Date.parse(iso);
    if (t <= dayStart.getTime()) return 0;
    if (t >= dayEnd.getTime()) return end ? 1440 : 0;
    return toWarsaw(new Date(t)).minutes;
  };
  const busyBlocks = (busy ?? []).map((b) => [minuteOf(b.starts_at), minuteOf(b.ends_at, true)] as const).filter(([s, e]) => e > s);
  const lessonBlocks = active.map((l) => ({ lesson: l, start: minuteOf(l.starts_at), end: minuteOf(l.ends_at, true) }));

  const marks = [...available.flat(), ...blocked.flat(), ...busyBlocks.flat(), ...lessonBlocks.flatMap((b) => [b.start, b.end])];
  // oś od godziny przed pierwszym wydarzeniem do godziny po ostatnim (min. 6 godzin), pusty dzień 8:00–20:00
  let firstHour = marks.length ? Math.max(0, Math.floor(Math.min(...marks) / 60) - 1) : 8;
  let lastHour = marks.length ? Math.min(24, Math.ceil(Math.max(...marks) / 60) + 1) : 20;
  if (lastHour - firstHour < 6) {
    lastHour = Math.min(24, firstHour + 6);
    firstHour = Math.max(0, lastHour - 6);
  }
  const hours = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i);
  const top = (minutes: number) => ((minutes - firstHour * 60) / 60) * HOUR_PX;
  const height = (s: number, e: number) => Math.max(((e - s) / 60) * HOUR_PX, 18);

  const now = requestTime();
  const nowMinutes = date === today ? toWarsaw(new Date(now)).minutes : null;
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const lessonDays = new Set((weekLessons ?? []).map((l) => toWarsaw(new Date(l.starts_at)).date));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/tutor/kalendarz?tydzien=${weekStart}`} className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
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
          <h1 className="text-xl font-semibold first-letter:uppercase">{titleFormat.format(at(date))}</h1>
          <p className="text-muted-foreground text-sm">
            {active.length === 0 ? "Brak lekcji" : `${active.length} ${active.length === 1 ? "lekcja" : active.length < 5 ? "lekcje" : "lekcji"}`}
            {isVacation && " · urlop"}
          </p>
        </div>
        <Link href={`/tutor/kalendarz/dzien/${addDays(date, 1)}`} className={buttonVariants({ variant: "outline", size: "icon-sm" })} aria-label="Następny dzień">
          <ChevronRight />
        </Link>
      </div>

      {/* pasek tygodnia jak w kalendarzu w telefonie: kropka = są lekcje */}
      <nav className="grid grid-cols-7 gap-1" aria-label="Dni tygodnia">
        {weekDays.map((d) => (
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
            <span className={cn("size-1.5 rounded-full", lessonDays.has(d) ? (d === date ? "bg-primary-foreground" : "bg-primary") : "bg-transparent")} />
          </Link>
        ))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* oś czasu */}
        <section aria-label="Oś czasu" className="rounded-xl border p-2">
          <div className="relative" style={{ height: hours.length * HOUR_PX }}>
            {hours.map((h) => (
              <div key={h} className="absolute inset-x-0 flex border-t" style={{ top: top(h * 60) }}>
                <span className="text-muted-foreground bg-background -mt-2 w-11 pr-2 text-right text-[11px]">{minutesToHhmm(h * 60)}</span>
              </div>
            ))}
            <div className="absolute inset-y-0 right-0 left-12">
              {available.map(([s, e]) => (
                <div key={`a-${s}`} className="absolute inset-x-0 rounded-md bg-emerald-500/10" style={{ top: top(s), height: height(s, e) }}>
                  <span className="px-1.5 text-[10px] text-emerald-800 dark:text-emerald-300">dostępny</span>
                </div>
              ))}
              {blocked.map(([s, e]) => (
                <div key={`b-${s}`} className="bg-destructive/10 absolute inset-x-0 rounded-md" style={{ top: top(s), height: height(s, e) }}>
                  <span className="text-destructive px-1.5 text-[10px]">zablokowane</span>
                </div>
              ))}
              {busyBlocks.map(([s, e]) => (
                <div
                  key={`c-${s}`}
                  className="text-muted-foreground absolute right-0 left-1/2 rounded-md border border-dashed bg-[repeating-linear-gradient(45deg,transparent,transparent_6px,var(--muted)_6px,var(--muted)_12px)]"
                  style={{ top: top(s), height: height(s, e) }}
                >
                  <span className="bg-background/80 px-1.5 text-[10px]">Twój kalendarz</span>
                </div>
              ))}
              {lessonBlocks.map(({ lesson: l, start, end }) => (
                <a
                  key={l.id}
                  href={`#lekcja-${l.id}`}
                  className={cn(
                    "absolute inset-x-1 flex flex-col overflow-hidden rounded-lg border-l-4 px-2 py-1 text-xs shadow-sm",
                    l.status === "confirmed" || l.status === "completed" || l.status === "paid_out"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-primary bg-primary/15 border-dashed",
                  )}
                  style={{ top: top(start), height: height(start, end) }}
                >
                  <span className="font-medium">
                    {minutesToHhmm(start)}–{minutesToHhmm(end)} · {l.student?.first_name ?? "uczeń"}
                  </span>
                  <span className="truncate opacity-90">
                    {l.booking?.offering?.subject?.name ?? "Lekcja"} · {l.mode === "online" ? "online" : l.mode === "at_tutor" ? "u Ciebie" : (l.address ?? "u ucznia")}
                  </span>
                </a>
              ))}
              {nowMinutes !== null && nowMinutes >= firstHour * 60 && nowMinutes <= lastHour * 60 && (
                <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: top(nowMinutes) }}>
                  <span className="-ml-1 size-2.5 rounded-full bg-red-500" />
                  <span className="h-0.5 flex-1 bg-red-500" />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* szczegóły lekcji */}
        <section className="flex flex-col gap-3" aria-label="Lekcje tego dnia">
          {active.length === 0 && (
            <div className="text-muted-foreground rounded-xl border p-4 text-sm">
              {isVacation ? "Masz tego dnia urlop." : available.length ? "Nikt jeszcze nie zarezerwował lekcji na ten dzień." : "Tego dnia nie przyjmujesz rezerwacji."}
            </div>
          )}
          {active.map((l) => {
            const status = lessonStatus(l.status);
            const start = toWarsaw(new Date(l.starts_at)).time;
            const end = toWarsaw(new Date(l.ends_at)).time;
            const place = l.mode === "at_tutor" ? (l.address ?? tutor?.address ?? null) : l.mode === "at_student" ? l.address : null;
            const last = lastNote.get(l.student_id);
            const canJoin = l.status === "confirmed" && l.meeting_url && now >= Date.parse(l.starts_at) - 10 * 60_000 && now <= Date.parse(l.ends_at);
            return (
              <article key={l.id} id={`lekcja-${l.id}`} className="flex scroll-mt-20 flex-col gap-3 rounded-xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-lg font-semibold">
                    {start}–{end}
                  </p>
                  <Badge variant={status.tone}>{status.label}</Badge>
                </div>

                <div className="flex flex-col gap-0.5">
                  <p className="font-medium">
                    {l.booking?.offering?.subject?.name ?? "Lekcja"} · {l.student?.first_name ?? "uczeń"}
                  </p>
                  {l.student?.level && <p className="text-muted-foreground text-sm">{levelLabel(l.student.level)}</p>}
                </div>

                <div className="flex items-start gap-2 text-sm">
                  {l.mode === "online" ? (
                    <>
                      <Video className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>Online{!canJoin && now < Date.parse(l.starts_at) ? ". Link do lekcji otworzy się 10 minut przed startem." : ""}</span>
                    </>
                  ) : (
                    <>
                      {l.mode === "at_tutor" ? (
                        <House className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                      ) : (
                        <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                      )}
                      <span className="flex flex-col">
                        <span>{l.mode === "at_tutor" ? "U Ciebie" : "U ucznia"}{place ? `: ${place}` : ", adres pojawi się po opłaceniu"}</span>
                        {place && l.mode === "at_student" && (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary inline-flex items-center gap-1 text-xs underline underline-offset-4"
                          >
                            Pokaż na mapie <ExternalLink className="size-3" aria-hidden />
                          </a>
                        )}
                      </span>
                    </>
                  )}
                </div>

                {(l.booking?.notes || l.student?.goals || last || l.student?.notes) && (
                  <div className="bg-muted/50 flex flex-col gap-2 rounded-lg p-3 text-sm">
                    <p className="inline-flex items-center gap-1.5 font-medium">
                      <BookOpen className="size-4" aria-hidden /> Co przerobić
                    </p>
                    {l.booking?.notes && <Detail label="Wiadomość przy rezerwacji" text={l.booking.notes} />}
                    {l.student?.goals && <Detail label="Cele ucznia" text={l.student.goals} />}
                    {last?.note?.homework && <Detail label="Praca domowa z ostatniej lekcji" text={last.note.homework} />}
                    {last?.note?.to_improve && <Detail label="Do poprawy" text={last.note.to_improve} />}
                    {last?.note?.topic && <Detail label="Ostatni temat" text={last.note.topic} />}
                    {last?.privateNote && <Detail label="Twoja prywatna notatka" text={last.privateNote} />}
                    {l.student?.notes && <Detail label="Uwagi rodzica" text={l.student.notes} />}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {canJoin && (
                    <a href={l.meeting_url!} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}>
                      <Video aria-hidden /> Dołącz
                    </a>
                  )}
                  <Link href={`/tutor/lekcje/${l.id}`} className={buttonVariants({ variant: canJoin ? "outline" : "default", size: "sm" })}>
                    Szczegóły i notatka
                  </Link>
                  <form action={openLessonConversation}>
                    <input type="hidden" name="lessonId" value={l.id} />
                    <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
                      <MessageCircle aria-hidden /> Napisz
                    </button>
                  </form>
                  <Link href={`/tutor/uczniowie/${l.student_id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                    Karta ucznia
                  </Link>
                </div>
              </article>
            );
          })}

          {other.length > 0 && (
            <div className="flex flex-col gap-1 rounded-xl border p-4 text-sm">
              <p className="text-muted-foreground">Odwołane i nieopłacone</p>
              {other.map((l) => (
                <Link key={l.id} href={`/tutor/lekcje/${l.id}`} className="text-muted-foreground flex justify-between gap-2 line-through hover:underline">
                  <span>
                    {toWarsaw(new Date(l.starts_at)).time} · {l.student?.first_name ?? "uczeń"}
                  </span>
                  <span className="no-underline">{lessonStatus(l.status).label}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Detail({ label, text }: { label: string; text: string }) {
  return (
    <p className="[overflow-wrap:anywhere] whitespace-pre-line">
      <span className="text-muted-foreground">{label}: </span>
      {text}
    </p>
  );
}
