"use client";

import { Pencil } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import type { StepState } from "@/app/onboarding/tutor/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { addException, deleteExceptions, updateException } from "./actions";

const KINDS = [
  { value: "urlop", label: "Urlop", hint: "Całe dni bez lekcji." },
  { value: "blokada", label: "Blokada", hint: "Zablokuj kilka godzin jednego dnia." },
  { value: "dodatkowe", label: "Dodatkowe godziny", hint: "Jednorazowo, poza stałym grafikiem." },
] as const;

type Kind = (typeof KINDS)[number]["value"];
export type ExceptionRow = { id: string; date: string; type: "blocked" | "extra"; start_time: string | null; end_time: string | null };
/** Pozycja na liście: kolejne dni urlopu jako jeden zakres, blokada / dodatkowe godziny osobno. */
type Item = { ids: string[]; kind: Kind; from: string; to: string; start: string | null; end: string | null };

const nextDay = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const short = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("pl-PL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function group(exceptions: ExceptionRow[]): Item[] {
  const items: Item[] = [];
  for (const e of [...exceptions].sort((a, b) => a.date.localeCompare(b.date) || (a.start_time ?? "").localeCompare(b.start_time ?? ""))) {
    const kind: Kind = e.type === "extra" ? "dodatkowe" : e.start_time ? "blokada" : "urlop";
    const last = items.at(-1);
    if (kind === "urlop" && last?.kind === "urlop" && nextDay(last.to) === e.date) {
      last.ids.push(e.id);
      last.to = e.date;
    } else {
      items.push({ ids: [e.id], kind, from: e.date, to: e.date, start: e.start_time?.slice(0, 5) ?? null, end: e.end_time?.slice(0, 5) ?? null });
    }
  }
  return items;
}

const describe = (x: Item) =>
  x.kind === "urlop"
    ? x.from === x.to
      ? short(x.from)
      : `${short(x.from)} – ${short(x.to)}`
    : `${short(x.from)}, ${x.start}–${x.end}`;

const KIND_LABEL: Record<Kind, string> = { urlop: "urlop", blokada: "blokada", dodatkowe: "dodatkowe godziny" };

/** Urlopy i zmiany w grafiku: dodawanie, a po kliknięciu „zmień” edycja tej samej pozycji (jak w aplikacji). */
export function ExceptionsPanel({ today, exceptions }: { today: string; exceptions: ExceptionRow[] }) {
  const [editing, setEditing] = useState<Item | null>(null);
  const items = group(exceptions);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <ExceptionForm key={editing?.ids.join(",") ?? "new"} today={today} item={editing} onDone={() => setEditing(null)} />
      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="font-medium">Nadchodzące zmiany</h2>
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">Brak urlopów i zmian w grafiku.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li
                key={item.ids[0]}
                className={cn("flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-sm", editing?.ids[0] === item.ids[0] && "bg-muted")}
              >
                <span>
                  <span className="text-muted-foreground">{KIND_LABEL[item.kind]}:</span> {describe(item)}
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <button type="button" onClick={() => setEditing(item)} className="text-muted-foreground inline-flex items-center gap-1 text-xs underline">
                    <Pencil className="size-3" aria-hidden /> zmień
                  </button>
                  <form action={deleteExceptions}>
                    <input type="hidden" name="ids" value={item.ids.join(",")} />
                    <button type="submit" className="text-muted-foreground hover:text-destructive text-xs underline">
                      usuń
                    </button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ExceptionForm({ today, item, onDone }: { today: string; item: Item | null; onDone: () => void }) {
  const [kind, setKind] = useState<Kind>(item?.kind ?? "urlop");
  const [state, action, pending] = useActionState<StepState, FormData>(item ? updateException : addException, {});
  const current = KINDS.find((k) => k.value === kind)!;
  // po zapisaniu zmiany wracamy do dodawania
  useEffect(() => {
    if (item && state.message) onDone();
  }, [state, item, onDone]);

  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border p-4">
      <h2 className="font-medium">{item ? "Zmień" : "Dodaj zmianę w grafiku"}</h2>
      <input type="hidden" name="kind" value={kind} />
      {item && <input type="hidden" name="ids" value={item.ids.join(",")} />}
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Rodzaj zmiany">
        {KINDS.map((k) => (
          <button
            key={k.value}
            type="button"
            role="radio"
            aria-checked={k.value === kind}
            onClick={() => setKind(k.value)}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              k.value === kind ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted",
            )}
          >
            {k.label}
          </button>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">{current.hint}</p>

      {kind === "urlop" ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="from">Od</Label>
            <Input id="from" name="from" type="date" min={today} defaultValue={item?.from ?? today} required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="to">Do (włącznie)</Label>
            <Input id="to" name="to" type="date" min={today} defaultValue={item?.to ?? today} required />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="date">Dzień</Label>
            <Input id="date" name="date" type="date" min={today} defaultValue={item?.from ?? today} required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="start">Od</Label>
            <Input id="start" name="start" type="time" step={900} defaultValue={item?.start ?? "16:00"} required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="end">Do</Label>
            <Input id="end" name="end" type="time" step={900} defaultValue={item?.end ?? "18:00"} required />
          </div>
        </div>
      )}

      <p className="text-muted-foreground text-xs">
        Zmiana nie odwołuje zarezerwowanych lekcji. Jeśli nie możesz ich poprowadzić, odwołaj je na stronie lekcji, a uczeń dostanie pełny zwrot.
      </p>
      <FormMessage error={state.error} message={state.message} />
      <div className="flex gap-2">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Zapisywanie…" : item ? "Zapisz zmiany" : "Zapisz"}
        </Button>
        {item && (
          <Button type="button" variant="ghost" onClick={onDone}>
            Anuluj
          </Button>
        )}
      </div>
    </form>
  );
}
