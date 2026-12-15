import type { Metadata } from "next";
import Link from "next/link";
import { FormMessage } from "@/components/form-message";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { requestTime } from "@/lib/clock";
import { formatPLN } from "@/lib/money/split";
import { getSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { toWarsaw, warsawToUtc } from "@/lib/warsaw-time";

export const metadata: Metadata = { title: "Pulpit" };

const MODE_LABELS: Record<string, string> = { online: "online", at_tutor: "u Ciebie", at_student: "u ucznia" };

const STATUS: Record<string, { label: string; hint: string }> = {
  draft: { label: "Szkic", hint: "Dokończ profil, żeby pojawić się w wyszukiwarce." },
  pending: { label: "W weryfikacji", hint: "Sprawdzamy Twój profil." },
  active: { label: "Aktywny", hint: "Twój profil jest widoczny dla uczniów." },
  suspended: { label: "Zawieszony", hint: "Skontaktuj się z nami, żeby wyjaśnić sprawę." },
};

export default async function TutorDashboardPage({ searchParams }: PageProps<"/tutor">) {
  const user = await requireRole(["tutor"]);
  const justPublished = (await searchParams).opublikowano === "1";
  const supabase = await createClient();

  const now = requestTime();
  const monthStart = warsawToUtc(`${toWarsaw(new Date(now)).date.slice(0, 8)}01`, 0)!.toISOString();
  const [{ data: tutor }, { data: upcomingLessons }, { data: earned }, { data: toMark }, { data: requests }] = await Promise.all([
    supabase.from("tutors").select("slug, status, plan, payouts_enabled, rating_avg").eq("id", user.id).single(),
    supabase
      .from("lessons")
      .select("id, starts_at, ends_at, mode, status, student:students(first_name), booking:bookings(type, offering:tutor_offerings(subject:subjects(name)))")
      .eq("tutor_id", user.id)
      .in("status", ["confirmed", "scheduled"])
      .gte("ends_at", new Date(now).toISOString())
      .order("starts_at")
      .limit(8),
    supabase
      .from("lessons")
      .select("tutor_net, status, starts_at")
      .eq("tutor_id", user.id)
      .in("status", ["completed", "paid_out"]),
    // "Akcje wymagające reakcji" (SPEC.md "Pulpit", pkt 3)
    supabase
      .from("lessons")
      .select("id, starts_at, student:students(first_name)")
      .eq("tutor_id", user.id)
      .eq("status", "confirmed")
      .lte("starts_at", new Date(now).toISOString())
      .order("starts_at"),
    supabase
      .from("lesson_reschedule_requests")
      .select("id, lesson_id, new_starts_at, lesson:lessons!inner(tutor_id, starts_at)")
      .eq("status", "pending")
      .eq("lesson.tutor_id", user.id),
  ]);
  const earnedThisMonth = (earned ?? []).filter((l) => l.starts_at >= monthStart).reduce((sum, l) => sum + (l.tutor_net ?? 0), 0);
  const toPayOut = (earned ?? []).filter((l) => l.status === "completed").reduce((sum, l) => sum + (l.tutor_net ?? 0), 0);
  const upcoming = upcomingLessons?.length ?? 0;

  const status = STATUS[tutor?.status ?? "draft"];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Pulpit</h1>
        <Badge variant={tutor?.status === "active" ? "default" : "secondary"}>{status.label}</Badge>
        {tutor?.plan === "pro" && <Badge variant="outline">Pro</Badge>}
      </div>

      {justPublished && (
        <FormMessage message="Profil opublikowany. Uczniowie mogą Cię już znaleźć w wyszukiwarce." />
      )}

      {tutor?.status === "draft" ? (
        <Card>
          <CardHeader>
            <CardTitle>Dokończ profil</CardTitle>
            <CardDescription>{status.hint} To zajmie około 10 minut.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/onboarding/tutor" className={buttonVariants()}>
              Przejdź do kreatora
            </Link>
          </CardContent>
        </Card>
      ) : (
        tutor?.slug && (
          <p className="text-muted-foreground text-sm">
            {status.hint}{" "}
            <Link href={`/korepetytor/${tutor.slug}`} className="text-foreground underline underline-offset-4">
              Zobacz swój profil publiczny
            </Link>
          </p>
        )
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Zarobki w tym miesiącu" value={formatPLN(earnedThisMonth)} />
        <Tile label="Do wypłaty" value={formatPLN(toPayOut)} />
        <Tile label="Nadchodzące lekcje" value={upcoming === 8 ? "8+" : String(upcoming)} />
        <Tile label="Średnia ocena" value={tutor?.rating_avg ? String(tutor.rating_avg) : "brak"} />
      </div>
      <Link href="/tutor/finanse" className="text-muted-foreground -mt-3 self-end text-sm underline-offset-4 hover:underline">
        Finanse i eksport CSV →
      </Link>

      {((toMark ?? []).length > 0 || (requests ?? []).length > 0) && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg">Do zrobienia</h2>
          <ul className="flex flex-col divide-y rounded-xl border border-amber-500/40">
            {(requests ?? []).map((r) => (
              <li key={r.id}>
                <Link href={`/tutor/lekcje/${r.lesson_id}`} className="hover:bg-muted/50 flex justify-between gap-3 px-4 py-3 text-sm">
                  <span>
                    Prośba o przeniesienie lekcji z <span className="first-letter:uppercase">{formatLessonTime(r.lesson.starts_at)}</span>
                  </span>
                  <span className="text-muted-foreground shrink-0">odpowiedz →</span>
                </Link>
              </li>
            ))}
            {(toMark ?? []).map((l) => (
              <li key={l.id}>
                <Link href={`/tutor/lekcje/${l.id}`} className="hover:bg-muted/50 flex justify-between gap-3 px-4 py-3 text-sm">
                  <span>
                    Oznacz lekcję: {formatLessonTime(l.starts_at)} · {l.student?.first_name}
                  </span>
                  <span className="text-muted-foreground shrink-0">oznacz →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg">Najbliższe lekcje</h2>
          <Link href="/tutor/kalendarz" className="text-muted-foreground text-sm underline underline-offset-4">
            Kalendarz
          </Link>
        </div>
        {upcomingLessons && upcomingLessons.length > 0 ? (
          <ul className="flex flex-col divide-y rounded-xl border">
            {upcomingLessons.map((l) => (
              <li key={l.id}>
                <Link href={`/tutor/lekcje/${l.id}`} className="hover:bg-muted/50 flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium first-letter:uppercase">{formatLessonTime(l.starts_at)}</p>
                  <p className="text-muted-foreground truncate text-xs">
                    {[
                      l.booking?.offering?.subject?.name,
                      l.student?.first_name,
                      MODE_LABELS[l.mode],
                      l.booking?.type === "trial" ? "lekcja próbna" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {l.status === "scheduled" && <Badge variant="secondary">do opłacenia</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">Brak zaplanowanych lekcji.</p>
        )}
      </section>

      {(await getSettings()).online_payments && !tutor?.payouts_enabled && tutor?.status !== "draft" && (
        <Card>
          <CardHeader>
            <CardTitle>Podłącz konto do wypłat</CardTitle>
            <CardDescription>Bez tego uczniowie nie znajdą Cię w wyszukiwarce. Zajmie to ok. 5–10 minut.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/tutor/wyplaty" className={buttonVariants()}>
              Podłącz wypłaty
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-xl">{value}</CardTitle>
      </CardHeader>
    </Card>
  );
}
