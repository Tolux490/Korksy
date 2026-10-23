"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { WEEKDAYS } from "@/lib/search-params";
import type { OwnTutor } from "@/lib/tutor-self";
import { addRule, deleteRule, saveCalendarSettings, type StepState } from "../actions";
import { Field } from "./field";

export function StepAvailability({ own }: { own: OwnTutor }) {
  const [state, action, pending] = useActionState<StepState, FormData>(addRule, {});

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted-foreground text-sm">
        Podaj godziny, w których zwykle uczysz (czas polski). Uczniowie zobaczą w nich wolne terminy, bez już zajętych lekcji. Urlopy i pojedyncze zmiany dodasz później w kalendarzu.
      </p>

      <ul className="flex flex-col divide-y rounded-xl border">
        {WEEKDAYS.map((day) => {
          const rules = own.rules.filter((r) => r.weekday === day.value);
          return (
            <li key={day.value} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="w-28 shrink-0">{day.label}</span>
              <div className="flex flex-1 flex-wrap justify-end gap-1.5">
                {rules.length === 0 && <span className="text-muted-foreground">brak</span>}
                {rules.map((r) => (
                  <form key={r.id} action={deleteRule}>
                    <input type="hidden" name="id" value={r.id} />
                    <button
                      type="submit"
                      className="bg-muted hover:bg-destructive/10 hover:text-destructive rounded-full px-2.5 py-0.5 text-xs"
                      title="Usuń przedział"
                    >
                      {r.start_time.slice(0, 5)}–{r.end_time.slice(0, 5)} ×
                    </button>
                  </form>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      <form action={action} className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="font-medium">Dodaj przedział</h2>
        <div className="grid grid-cols-3 gap-2">
          <Field label="Dzień" htmlFor="weekday">
            <NativeSelect id="weekday" name="weekday" defaultValue="1">
              {WEEKDAYS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Od" htmlFor="start" error={state.fieldErrors?.start}>
            <Input id="start" name="start" type="time" step={900} defaultValue="16:00" required />
          </Field>
          <Field label="Do" htmlFor="end" error={state.fieldErrors?.end}>
            <Input id="end" name="end" type="time" step={900} defaultValue="20:00" required />
          </Field>
        </div>
        <FormMessage error={state.error} />
        <Button type="submit" variant="secondary" disabled={pending}>
          Dodaj
        </Button>
      </form>

      <CalendarSettings tutor={own.tutor} />

      <Link
        href="/onboarding/tutor/5"
        aria-disabled={!own.progress.done[4]}
        className={buttonVariants({
          size: "lg",
          className: !own.progress.done[4] ? "pointer-events-none opacity-50" : undefined,
        })}
      >
        Dalej
      </Link>
    </div>
  );
}

function CalendarSettings({ tutor }: { tutor: OwnTutor["tutor"] }) {
  const [state, action, pending] = useActionState<StepState, FormData>(saveCalendarSettings, {});
  return (
    <form action={action} className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="font-medium">Ustawienia rezerwacji</h2>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Przerwa" htmlFor="bufferMin">
          <NativeSelect id="bufferMin" name="bufferMin" defaultValue={String(tutor.buffer_min)}>
            {[0, 10, 15, 30].map((v) => (
              <option key={v} value={v}>
                {v} min
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Wyprzedzenie" htmlFor="minNoticeH">
          <NativeSelect id="minNoticeH" name="minNoticeH" defaultValue={String(tutor.min_notice_h)}>
            {[2, 6, 12, 24, 48].map((v) => (
              <option key={v} value={v}>
                {v} h
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Krok" htmlFor="slotStepMin">
          <NativeSelect id="slotStepMin" name="slotStepMin" defaultValue={String(tutor.slot_step_min)}>
            {[15, 30].map((v) => (
              <option key={v} value={v}>
                co {v} min
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <p className="text-muted-foreground text-xs">
        Przerwa między lekcjami, minimalny czas od rezerwacji do lekcji i co ile minut mogą zaczynać się lekcje.
      </p>
      <FormMessage error={state.error} message={state.message} />
      <Button type="submit" variant="secondary" disabled={pending}>
        Zapisz ustawienia
      </Button>
    </form>
  );
}
