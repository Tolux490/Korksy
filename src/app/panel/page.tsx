import type { Metadata } from "next";
import Link from "next/link";
import { regenerateMyIcalToken } from "@/app/konto/actions";
import { CalendarFeedCard } from "@/components/calendar-feed-card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { requestTime } from "@/lib/clock";
import { publicEnv } from "@/lib/env";
import { lessonStatus } from "@/lib/lesson-status";
import { levelLabel } from "@/lib/levels";
import { STUDENT_AREA_ROLES } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { plural } from "@/lib/plural";
import { walletBalance } from "@/lib/wallet";
import { formatPLN } from "@/lib/money/split";

export const metadata: Metadata = { title: "Moje lekcje" };

/** Zakładki "Moje lekcje" (SPEC.md "Po rezerwacji", pkt 1). */
const TABS = [
  { value: "nadchodzace", label: "Nadchodzące", statuses: ["held", "scheduled", "confirmed"] },
  { value: "przeszle", label: "Przeszłe", statuses: ["completed", "paid_out", "disputed", "refunded"] },
  { value: "odwolane", label: "Odwołane", statuses: ["cancelled"] },
] as const;

export default async function PanelPage({ searchParams }: PageProps<"/panel">) {
  const user = await requireRole(STUDENT_AREA_ROLES);
  const { widok, dziecko } = await searchParams;
  const tab = TABS.find((t) => t.value === widok) ?? TABS[0];
  const supabase = await createClient();
  const now = requestTime();

  const [{ data: students }, { data: me }] = await Promise.all([
    supabase.from("students").select("id, first_name, level").order("created_at"),
    supabase.from("profiles").select("ical_token").eq("id", user.id).single(),
  ]);
  const balance = user.role === "student_minor" ? 0 : await walletBalance(user.id);
  const childFilter = (students ?? []).find((s) => s.id === dziecko)?.id;

  // RLS zwraca tylko lekcje dzieci rodzica / własne lekcje ucznia
  let query = supabase
    .from("lessons")
    .select("id, starts_at, ends_at, status, mode, student_id, tutor_id, meeting_url, address, booking:bookings(offering:tutor_offerings(subject:subjects(name)))")
    .in("status", [...tab.statuses])
    .order("starts_at", { ascending: tab.value === "nadchodzace" })
    .limit(30);
  if (tab.value === "nadchodzace") query = query.gte("ends_at", new Date(now).toISOString());
  if (childFilter) query = query.eq("student_id", childFilter);
  const { data: lessons } = await query;

  // pakiety: "zostały 3 z 8 lekcji, ważne do 12.12" (SPEC.md "Po rezerwacji", pkt 6)
  const { data: packages } =
    user.role === "student_minor"
      ? { data: [] }
      : await supabase
          .from("package_purchases")
          .select("id, lessons_total, lessons_used, valid_until, tutor_id, student_id, booking:bookings!inner(status, offering:tutor_offerings(subject:subjects(name)))")
          .eq("status", "active")
          .eq("booking.status", "confirmed")
          .order("valid_until");

  const studentName = new Map((students ?? []).map((s) => [s.id, s.first_name]));
  // nazwy korepetytorów z widoku publicznego (konto dziecka nie widzi rezerwacji rodzica)
  const tutorIds = [...new Set([...(lessons ?? []).map((l) => l.tutor_id), ...(packages ?? []).map((p) => p.tutor_id)])];
  const { data: tutors } = tutorIds.length
    ? await supabase.from("public_tutors").select("id, display_name, slug").in("id", tutorIds)
    : { data: [] };
  const tutorById = new Map((tutors ?? []).map((t) => [t.id, t.display_name]));
  const tutorSlug = new Map((tutors ?? []).map((t) => [t.id, t.slug]));
  // link do lekcji online aktywny 10 min przed startem (SPEC.md "Po rezerwacji", pkt 3)
  const canJoin = (l: { starts_at: string; ends_at: string }) =>
    now >= Date.parse(l.starts_at) - 10 * 60_000 && now <= Date.parse(l.ends_at);
  const firstName = user.fullName.split(" ")[0] || "Cześć";
  const isParent = user.role === "parent";
  const href = (over: { widok?: string; dziecko?: string | null }) => {
    const qs = new URLSearchParams();
    const w = over.widok ?? tab.value;
    const d = over.dziecko === undefined ? childFilter : over.dziecko;
    if (w !== "nadchodzace") qs.set("widok", w);
    if (d) qs.set("dziecko", d);
    return qs.size ? `/panel?${qs}` : "/panel";
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Cześć, {firstName}!</h1>
        {user.role !== "student_minor" && (
          <Link href="/panel/platnosci" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
            {balance > 0 ? `Saldo: ${formatPLN(balance)}` : "Płatności i potwierdzenia"}
          </Link>
        )}
      </div>

      <nav className="flex gap-1 border-b" aria-label="Rodzaj lekcji">
        {TABS.map((t) => (
          <Link
            key={t.value}
            href={href({ widok: t.value })}
            aria-current={t.value === tab.value ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              t.value === tab.value ? "border-primary font-medium" : "text-muted-foreground border-transparent",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {(packages ?? []).length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Pakiety">
          {(packages ?? []).map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
              <div>
                <p className="font-medium">
                  Pakiet: {p.booking.offering?.subject?.name} · {tutorById.get(p.tutor_id)}
                  {isParent && ` · ${studentName.get(p.student_id)}`}
                </p>
                <p className="text-muted-foreground text-xs">
                  {plural(p.lessons_total - p.lessons_used, "Została", "Zostały", "Zostało")} {p.lessons_total - p.lessons_used} z {p.lessons_total} lekcji · ważny do {formatLessonTime(p.valid_until)}
                </p>
              </div>
              {p.lessons_used < p.lessons_total && tutorSlug.get(p.tutor_id) && (
                <Link href={`/korepetytor/${tutorSlug.get(p.tutor_id)}#terminy`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                  Zarezerwuj z pakietu
                </Link>
              )}
            </div>
          ))}
        </section>
      )}

      {isParent && (students ?? []).length > 1 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Filtr dziecka">
          {[{ id: null, first_name: "Wszystkie dzieci" }, ...(students ?? [])].map((s) => (
            <Link
              key={s.id ?? "all"}
              href={href({ dziecko: s.id })}
              className={cn(
                "rounded-full border px-3 py-1 text-xs",
                (s.id ?? undefined) === childFilter ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted",
              )}
            >
              {s.first_name}
            </Link>
          ))}
        </div>
      )}

      {lessons && lessons.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {lessons.map((lesson) => {
            const status = lessonStatus(lesson.status);
            return (
              <li key={lesson.id}>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle className="first-letter:uppercase">
                      <Link href={`/panel/lekcje/${lesson.id}`} className="hover:underline">
                        {formatLessonTime(lesson.starts_at)}
                      </Link>
                    </CardTitle>
                    <CardDescription>
                      {[
                        lesson.booking?.offering?.subject?.name,
                        tutorById.get(lesson.tutor_id),
                        isParent ? studentName.get(lesson.student_id) : null,
                        lesson.mode === "online" ? "online" : (lesson.address ?? "stacjonarnie"),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap items-center gap-2">
                    <Badge variant={status.tone}>{status.label}</Badge>
                    {lesson.status === "confirmed" && lesson.meeting_url && canJoin(lesson) && (
                      <a href={lesson.meeting_url} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}>
                        Dołącz do lekcji
                      </a>
                    )}
                    <Link href={`/panel/lekcje/${lesson.id}`} className="text-muted-foreground ml-auto text-xs underline">
                      szczegóły
                    </Link>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>
              {tab.value === "nadchodzace" ? "Brak zaplanowanych lekcji" : tab.value === "przeszle" ? "Brak przeszłych lekcji" : "Brak odwołanych lekcji"}
            </CardTitle>
            {tab.value === "nadchodzace" && (
              <CardDescription>
                {user.role === "student_minor"
                  ? "Gdy rodzic zarezerwuje lekcję, zobaczysz ją tutaj."
                  : "Znajdź korepetytora, wybierz termin i zapłać BLIK-iem."}
              </CardDescription>
            )}
          </CardHeader>
          {tab.value === "nadchodzace" && user.role !== "student_minor" && (
            <CardContent>
              <Link href="/szukaj" className={buttonVariants()}>
                Szukaj korepetytora
              </Link>
            </CardContent>
          )}
        </Card>
      )}

      {isParent && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Dzieci</h2>
            <Link href="/panel/dzieci" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Zarządzaj
            </Link>
          </div>
          {students && students.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {students.map((s) => (
                <li key={s.id}>
                  <Badge variant="outline">
                    {s.first_name} · {levelLabel(s.level)}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">Dodaj profil dziecka, żeby zarezerwować dla niego lekcję.</p>
          )}
        </section>
      )}

      {me && (
        <CalendarFeedCard
          url={`${publicEnv().NEXT_PUBLIC_APP_URL}/api/ical/${me.ical_token}.ics`}
          title={isParent ? "Lekcje wszystkich dzieci w Twoim kalendarzu" : "Twoje lekcje w kalendarzu"}
          description={
            isParent
              ? "Jeden link do Google albo Apple Calendar z lekcjami wszystkich dzieci. Nowe rezerwacje, zmiany terminów i odwołania aktualizują się same."
              : "Lekcje pojawią się w Twoim kalendarzu Google albo Apple i będą się aktualizować same."
          }
          regenerate={regenerateMyIcalToken}
        />
      )}
    </div>
  );
}
