"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { proposeStandingAction } from "@/app/stale-terminy/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";

const WEEKDAYS = ["Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota", "Niedziela"];
const MODES = { online: "Online", at_tutor: "U mnie", at_student: "U ucznia" } as const;

export interface StandingOffering {
  id: string;
  subject: string;
  modes: (keyof typeof MODES)[];
  durations: number[];
}

/** Propozycja stałego terminu (co tydzień) z karty ucznia; rodzic potwierdza i płaci w aplikacji albo na /stale-terminy. */
export function StandingForm({ studentId, offerings, firstDate }: { studentId: string; offerings: StandingOffering[]; firstDate: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(proposeStandingAction, {});
  const [offeringId, setOfferingId] = useState(offerings[0]?.id ?? "");
  const [mode, setMode] = useState<string>(offerings[0]?.modes[0] ?? "online");
  const offering = offerings.find((o) => o.id === offeringId) ?? offerings[0];
  if (!offering) return null;

  return (
    <details className="rounded-xl border p-4">
      <summary className="cursor-pointer font-medium">Ustal stały termin (co tydzień)</summary>
      <form action={action} className="mt-4 flex flex-col gap-3">
        <input type="hidden" name="studentId" value={studentId} />
        <p className="text-muted-foreground text-sm">
          Uczeń ma zarezerwowaną tę godzinę co tydzień. Rodzic potwierdza i płaci za każdą lekcję najpóźniej 24 h przed (albo automatycznie z karty).
          Prowizja jak zwykle.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="sf-offering">Przedmiot</Label>
            <NativeSelect id="sf-offering" name="offeringId" value={offering.id} onChange={(e) => setOfferingId(e.target.value)}>
              {offerings.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.subject}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="sf-duration">Długość</Label>
            <NativeSelect id="sf-duration" name="duration" defaultValue={String(offering.durations.includes(60) ? 60 : offering.durations[0])}>
              {offering.durations.map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="sf-weekday">Dzień tygodnia</Label>
            <NativeSelect id="sf-weekday" name="weekday" defaultValue="2">
              {WEEKDAYS.map((d, i) => (
                <option key={d} value={i + 1}>
                  {d}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="sf-start">Godzina</Label>
            <Input id="sf-start" name="start" type="time" step={900} defaultValue="17:00" required />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="sf-first">Od kiedy (pierwszy taki dzień od tej daty)</Label>
            <Input id="sf-first" name="firstDate" type="date" min={firstDate} defaultValue={firstDate} required />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="sf-mode">Forma</Label>
            <NativeSelect id="sf-mode" name="mode" value={offering.modes.includes(mode as keyof typeof MODES) ? mode : offering.modes[0]} onChange={(e) => setMode(e.target.value)}>
              {offering.modes.map((m) => (
                <option key={m} value={m}>
                  {MODES[m]}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        {mode === "at_student" && (
          <div className="flex flex-col gap-1">
            <Label htmlFor="sf-address">Adres ucznia</Label>
            <Input id="sf-address" name="address" maxLength={200} />
          </div>
        )}
        <div className="flex flex-col gap-1">
          <Label htmlFor="sf-note">Wiadomość dla rodzica (opcjonalnie)</Label>
          <Input id="sf-note" name="note" maxLength={500} placeholder="np. jak ustaliliśmy, wtorki przed maturą" />
        </div>
        <FormMessage {...state} />
        <Button type="submit" disabled={pending} className="self-start">
          {pending ? "Wysyłanie…" : "Wyślij propozycję"}
        </Button>
      </form>
    </details>
  );
}
