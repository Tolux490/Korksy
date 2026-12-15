"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import type { DaySlots } from "@/lib/slots";
import { APP_TIME_ZONE } from "@/lib/time";
import { cn } from "@/lib/utils";
import { addDays } from "@/lib/warsaw-time";

const WEEKS_AHEAD = 4;

const dayLabel = new Intl.DateTimeFormat("pl-PL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const timeLabel = new Intl.DateTimeFormat("pl-PL", { timeZone: APP_TIME_ZONE, hour: "2-digit", minute: "2-digit" });
const fullLabel = new Intl.DateTimeFormat("pl-PL", {
  timeZone: APP_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

// daty kalendarzowe "YYYY-MM-DD" formatujemy w UTC, żeby strefa przeglądarki ich nie przesunęła
const formatDay = (date: string) => dayLabel.format(new Date(`${date}T12:00:00Z`));

/** Wolne terminy na profilu (SPEC.md: kalendarz na 4 tygodnie do przodu) → rezerwacja wybranego terminu. */
export function SlotPicker({
  slug,
  durations,
  today,
  initial,
}: {
  slug: string;
  durations: number[];
  today: string;
  initial: { duration: number; days: DaySlots[] };
}) {
  const [duration, setDuration] = useState(initial.duration);
  const [week, setWeek] = useState(0);
  // wyniki pobrane z API, kluczem "długość|data początku"; pierwszy tydzień przychodzi z serwera
  const [cache, setCache] = useState<Record<string, DaySlots[] | "error">>(() => ({
    [`${initial.duration}|${today}`]: initial.days,
  }));
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const from = addDays(today, week * 7);
  const key = `${duration}|${from}`;
  const cached = cache[key];

  useEffect(() => {
    if (cached !== undefined) return;
    const controller = new AbortController();
    startTransition(async () => {
      try {
        const res = await fetch(`/api/tutors/${slug}/slots?duration=${duration}&from=${from}&days=7`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { days: DaySlots[] };
        setCache((c) => ({ ...c, [key]: body.days }));
      } catch {
        if (!controller.signal.aborted) setCache((c) => ({ ...c, [key]: "error" }));
      }
    });
    return () => controller.abort();
  }, [slug, duration, from, key, cached]);

  const error = cached === "error";
  const days = Array.isArray(cached) ? cached : [];
  const total = days.reduce((n, d) => n + d.slots.length, 0);

  return (
    <div className="flex flex-col gap-4">
      {durations.length > 1 && (
        <div className="flex gap-1.5" role="radiogroup" aria-label="Długość lekcji">
          {durations.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={d === duration}
              onClick={() => {
                setDuration(d);
                setSelected(null);
              }}
              className={cn(
                "h-9 rounded-full border px-4 text-sm font-medium transition-colors",
                d === duration ? "bg-ink text-background border-ink" : "bg-card hover:border-foreground/25",
              )}
            >
              {d} min
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Poprzedni tydzień"
          disabled={week === 0}
          onClick={() => setWeek((w) => w - 1)}
        >
          <ChevronLeft />
        </Button>
        <span className="text-ink text-sm font-semibold">
          {formatDay(from)} – {formatDay(addDays(from, 6))}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Następny tydzień"
          disabled={week >= WEEKS_AHEAD - 1}
          onClick={() => setWeek((w) => w + 1)}
        >
          <ChevronRight />
        </Button>
      </div>

      <div className={cn("flex flex-col gap-3 transition-opacity", pending && "opacity-50")} aria-busy={pending}>
        {error && <p className="text-destructive text-sm">Nie udało się pobrać terminów. Spróbuj ponownie.</p>}
        {!error && cached !== undefined && total === 0 && (
          <p className="text-muted-foreground text-sm">W tym tygodniu nie ma wolnych terminów. Sprawdź następny.</p>
        )}
        {days
          .filter((d) => d.slots.length > 0)
          .map((d) => (
            <div key={d.date} className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
              <p className="text-muted-foreground pt-2 text-xs font-medium capitalize sm:w-28 sm:shrink-0">{formatDay(d.date)}</p>
              <div className="flex flex-wrap gap-2">
                {d.slots.map((iso) => (
                  <button
                    key={iso}
                    type="button"
                    aria-pressed={iso === selected}
                    onClick={() => setSelected(iso === selected ? null : iso)}
                    className={cn(
                      "h-9 min-w-[4.5rem] rounded-xl px-3 text-sm font-medium tabular-nums transition-colors",
                      iso === selected
                        ? "bg-primary text-primary-foreground shadow-soft"
                        : "bg-secondary text-secondary-foreground hover:bg-primary/15",
                    )}
                  >
                    {timeLabel.format(new Date(iso))}
                  </button>
                ))}
              </div>
            </div>
          ))}
      </div>

      {selected && (
        <div className="bg-muted/70 flex flex-col gap-3 rounded-2xl p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-ink font-semibold first-letter:uppercase">
            {fullLabel.format(new Date(selected))}, {duration} min
          </p>
          <Link
            href={`/rezerwacja/${slug}?start=${encodeURIComponent(selected)}&duration=${duration}`}
            className={buttonVariants({ className: "w-full sm:w-auto" })}
          >
            Zarezerwuj ten termin
          </Link>
        </div>
      )}
    </div>
  );
}
