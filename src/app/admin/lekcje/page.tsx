import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Pagination } from "@/components/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { requireRole } from "@/lib/auth";
import { requestTime } from "@/lib/clock";
import { LESSON_STATUS, lessonStatus } from "@/lib/lesson-status";
import { formatPLN } from "@/lib/money/split";
import type { Database } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatLessonTime } from "@/lib/time";
import { ref } from "@/lib/ref";

export const metadata: Metadata = { title: "Admin: lekcje" };

type Status = Database["public"]["Enums"]["lesson_status"];
const PAGE_SIZE = 40;
const WHEN = { przyszle: "Nadchodzące", przeszle: "Przeszłe" } as const;

/** Wszystkie lekcje z filtrem po statusie i czasie (SPEC.md "panel admina" pkt 3). */
export default async function AdminLessonsPage({ searchParams }: PageProps<"/admin/lekcje">) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const status = Object.keys(LESSON_STATUS).find((s) => s === params.status) as Status | undefined;
  const when = params.kiedy === "przyszle" || params.kiedy === "przeszle" ? params.kiedy : undefined;
  const page = Math.max(1, Number(params.strona) || 1);

  let query = createAdminClient()
    .from("lessons")
    .select(
      "id, number, starts_at, status, price, mode, tutor:tutors(display_name), student:students(first_name), booking:bookings!lessons_booking_id_fkey(type, offering:tutor_offerings(subject:subjects(name)))",
      { count: "exact" },
    )
    .order("starts_at", { ascending: when === "przyszle" })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  const nowIso = new Date(requestTime()).toISOString();
  if (when === "przyszle") query = query.gte("starts_at", nowIso);
  if (when === "przeszle") query = query.lt("starts_at", nowIso);
  const { data: lessons, count } = await query;

  const hrefFor = (p: number) => {
    const sp = new URLSearchParams();
    if (status) sp.set("status", status);
    if (when) sp.set("kiedy", when);
    if (p > 1) sp.set("strona", String(p));
    return `/admin/lekcje${sp.size ? `?${sp}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Lekcje</h1>
      <Form action="/admin/lekcje" className="flex flex-wrap items-end gap-2">
        <NativeSelect name="status" defaultValue={status ?? ""} aria-label="Status" className="w-48">
          <option value="">Wszystkie statusy</option>
          {Object.keys(LESSON_STATUS).map((s) => (
            <option key={s} value={s}>
              {LESSON_STATUS[s].label} ({s})
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="kiedy" defaultValue={when ?? ""} aria-label="Kiedy" className="w-40">
          <option value="">Kiedykolwiek</option>
          {Object.entries(WHEN).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          Filtruj
        </Button>
      </Form>

      <p className="text-muted-foreground text-sm">Wyników: {count ?? 0}</p>
      <ul className="divide-y rounded-xl border text-sm">
        {(lessons ?? []).map((l) => {
          const s = lessonStatus(l.status);
          return (
            <li key={l.id}>
              <Link href={`/admin/lekcje/${l.id}`} className="hover:bg-muted/50 flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                <span className="text-muted-foreground font-mono text-xs">{ref("lesson", l.number)}</span>
                <span className="font-medium first-letter:uppercase">{formatLessonTime(l.starts_at)}</span>
                <span className="text-muted-foreground min-w-0 flex-1 truncate">
                  {[l.booking?.offering?.subject?.name, l.tutor?.display_name, l.student?.first_name, l.booking?.type === "trial" ? "próbna" : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span className="tabular-nums">{formatPLN(l.price)}</span>
                <Badge variant={s.tone}>{l.status}</Badge>
              </Link>
            </li>
          );
        })}
        {(lessons ?? []).length === 0 && <li className="text-muted-foreground px-3 py-6 text-center">Brak lekcji.</li>}
      </ul>
      <Pagination page={page} pageCount={Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE))} hrefFor={hrefFor} />
    </div>
  );
}
