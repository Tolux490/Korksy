"use client";

import { useActionState, useState } from "react";
import type { StepState } from "@/app/onboarding/tutor/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { addException } from "./actions";

const KINDS = [
  { value: "urlop", label: "Urlop", hint: "Całe dni bez lekcji." },
  { value: "blokada", label: "Blokada", hint: "Zablokuj kilka godzin jednego dnia." },
  { value: "dodatkowe", label: "Dodatkowe godziny", hint: "Jednorazowo, poza stałym grafikiem." },
] as const;

export function ExceptionForm({ today }: { today: string }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("urlop");
  const [state, action, pending] = useActionState<StepState, FormData>(addException, {});
  const current = KINDS.find((k) => k.value === kind)!;

  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border p-4">
      <h2 className="font-medium">Dodaj zmianę w grafiku</h2>
      <input type="hidden" name="kind" value={kind} />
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
            <Input id="from" name="from" type="date" min={today} defaultValue={today} required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="to">Do (włącznie)</Label>
            <Input id="to" name="to" type="date" min={today} defaultValue={today} required />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="date">Dzień</Label>
            <Input id="date" name="date" type="date" min={today} defaultValue={today} required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="start">Od</Label>
            <Input id="start" name="start" type="time" step={900} defaultValue="16:00" required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="end">Do</Label>
            <Input id="end" name="end" type="time" step={900} defaultValue="18:00" required />
          </div>
        </div>
      )}

      <p className="text-muted-foreground text-xs">
        Zmiana nie odwołuje zarezerwowanych lekcji. Jeśli nie możesz ich poprowadzić, odwołaj je na stronie lekcji, a uczeń dostanie pełny zwrot.
      </p>
      <FormMessage error={state.error} message={state.message} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Zapisywanie…" : "Zapisz"}
      </Button>
    </form>
  );
}
