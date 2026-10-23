"use client";

import { RefreshCw, Trash2 } from "lucide-react";
import { useActionState } from "react";
import type { StepState } from "@/app/onboarding/tutor/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addExternalCalendar, removeExternalCalendar, syncExternalCalendarsNow } from "./actions";

export interface ExternalCalendar {
  id: string;
  label: string;
  lastSynced: string | null;
  lastError: string | null;
  busyCount: number;
}

/**
 * Kalendarz w drugą stronę: zajętości z prywatnego kalendarza korepetytora chowają wolne terminy.
 * Pobieramy tylko godziny zajętości, bez tytułów i opisów wydarzeń.
 */
export function ExternalCalendars({ calendars }: { calendars: ExternalCalendar[] }) {
  const [state, action, pending] = useActionState<StepState, FormData>(addExternalCalendar, {});
  const [syncState, syncAction, syncing] = useActionState<StepState, FormData>(syncExternalCalendarsNow, {});
  return (
    <section className="flex flex-col gap-4 rounded-xl border p-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Twój kalendarz blokuje terminy</h2>
        <p className="text-muted-foreground text-sm">
          Podepnij kalendarz Google, Apple albo Outlook. Godziny, w których masz tam coś zaplanowanego, znikną z wolnych terminów
          (sprawdzamy co 15 minut). Widzimy tylko godziny zajętości, bez tytułów i opisów.
        </p>
      </div>

      {calendars.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border text-sm">
          {calendars.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{c.label}</span>
                <span className="text-muted-foreground block text-xs">
                  {c.lastError
                    ? `Błąd: ${c.lastError}`
                    : c.lastSynced
                      ? `${c.busyCount} zajętych terminów · sprawdzono ${c.lastSynced}`
                      : "czeka na pierwszą synchronizację"}
                </span>
              </span>
              <form action={removeExternalCalendar}>
                <input type="hidden" name="calendarId" value={c.id} />
                <Button type="submit" variant="ghost" size="icon-sm" aria-label={`Odłącz ${c.label}`}>
                  <Trash2 />
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {calendars.length > 0 && (
        <form action={syncAction} className="flex flex-col gap-2">
          <Button type="submit" variant="outline" size="sm" className="self-start" disabled={syncing}>
            <RefreshCw aria-hidden /> {syncing ? "Synchronizowanie…" : "Synchronizuj teraz"}
          </Button>
          <FormMessage error={syncState.error} message={syncState.message} />
        </form>
      )}

      {calendars.length < 3 && (
        <form action={action} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="calendar-url">Prywatny link do kalendarza (iCal)</Label>
            <Input id="calendar-url" name="url" required placeholder="https://… albo webcal://…" autoComplete="off" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="calendar-label">Nazwa (opcjonalnie)</Label>
            <Input id="calendar-label" name="label" maxLength={60} placeholder="np. Google prywatny" />
          </div>
          <FormMessage error={state.error} message={state.message} />
          <Button type="submit" className="self-start" disabled={pending}>
            {pending ? "Sprawdzanie kalendarza…" : "Podepnij kalendarz"}
          </Button>
        </form>
      )}

      <details className="text-muted-foreground text-sm">
        <summary className="text-foreground cursor-pointer">Skąd wziąć link?</summary>
        <div className="mt-2 flex flex-col gap-2">
          <p>
            <span className="text-foreground font-medium">Google Calendar</span> (na komputerze): Ustawienia → wybierz swój kalendarz po lewej
            → Integracja kalendarza → <em>Adres prywatny w formacie iCal</em>. Skopiuj i wklej tutaj.
          </p>
          <p>
            <span className="text-foreground font-medium">Apple (iCloud)</span>: w aplikacji Kalendarz na Macu albo na icloud.com kliknij ikonę
            udostępniania przy kalendarzu → zaznacz <em>Kalendarz publiczny</em> → skopiuj link (zaczyna się od webcal://). Link zna tylko
            ten, komu go dasz.
          </p>
          <p>
            <span className="text-foreground font-medium">Outlook</span>: Ustawienia → Kalendarz → Udostępnione kalendarze → Opublikuj
            kalendarz → skopiuj link ICS.
          </p>
        </div>
      </details>
    </section>
  );
}
