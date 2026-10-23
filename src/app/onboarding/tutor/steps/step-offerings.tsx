"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/form-message";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { LEVELS, levelLabel } from "@/lib/levels";
import { formatPLN } from "@/lib/money/split";
import { MODES } from "@/lib/search-params";
import type { OwnTutor } from "@/lib/tutor-self";
import { addOffering, deleteOffering, saveLocation, type StepState } from "../actions";
import { Field } from "./field";

export function StepOfferings({ own, subjects }: { own: OwnTutor; subjects: { id: number; name: string }[] }) {
  const taken = new Set(own.offerings.map((o) => o.subject_id));
  const needsAddress = own.offerings.some((o) => o.modes.includes("at_tutor"));
  const needsRadius = own.offerings.some((o) => o.modes.includes("at_student"));

  return (
    <div className="flex flex-col gap-6">
      {own.offerings.length > 0 && (
        <ul className="flex flex-col gap-2">
          {own.offerings.map((o) => (
            <li key={o.id} className="flex items-start justify-between gap-3 rounded-xl border p-3">
              <div className="min-w-0 text-sm">
                <p className="font-medium">{o.subject?.name}</p>
                <p className="text-muted-foreground text-xs">
                  {o.levels.map(levelLabel).join(", ")} · {o.modes.map((m) => MODES.find((x) => x.value === m)?.label).join(", ")}
                </p>
                <p className="mt-1 text-xs">
                  {[
                    o.price_45 && `45 min: ${formatPLN(o.price_45)}`,
                    o.price_60 && `60 min: ${formatPLN(o.price_60)}`,
                    o.price_90 && `90 min: ${formatPLN(o.price_90)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <form action={deleteOffering}>
                <input type="hidden" name="id" value={o.id} />
                <Button type="submit" variant="ghost" size="sm">
                  Usuń
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <AddOfferingForm subjects={subjects.filter((s) => !taken.has(s.id))} />

      {(needsAddress || needsRadius) && (
        <LocationForm
          address={own.tutor.address}
          radius={own.tutor.travel_radius_km}
          needsAddress={needsAddress}
          needsRadius={needsRadius}
        />
      )}

      <Link
        href="/onboarding/tutor/3"
        aria-disabled={!own.progress.done[2]}
        className={buttonVariants({
          size: "lg",
          className: !own.progress.done[2] ? "pointer-events-none opacity-50" : undefined,
        })}
      >
        Dalej
      </Link>
    </div>
  );
}

function AddOfferingForm({ subjects }: { subjects: { id: number; name: string }[] }) {
  const [state, action, pending] = useActionState<StepState, FormData>(addOffering, {});
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.message) formRef.current?.reset();
  }, [state]);

  if (subjects.length === 0) return null;

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4 rounded-xl border p-4">
      <h2 className="font-medium">Dodaj przedmiot</h2>

      <Field label="Przedmiot" htmlFor="subjectId" error={errors.subjectId}>
        <NativeSelect id="subjectId" name="subjectId" defaultValue="" required>
          <option value="" disabled>
            Wybierz…
          </option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Poziomy</legend>
        <div className="grid grid-cols-2 gap-2 text-sm">
          {LEVELS.map((l) => (
            <label key={l.value} className="flex items-center gap-2">
              <input type="checkbox" name="levels" value={l.value} className="accent-primary" />
              {l.label}
            </label>
          ))}
        </div>
        {errors.levels && <p className="text-destructive text-xs">{errors.levels}</p>}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Forma zajęć</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          {MODES.map((m) => (
            <label key={m.value} className="flex items-center gap-2">
              <input type="checkbox" name="modes" value={m.value} className="accent-primary" />
              {m.label}
            </label>
          ))}
        </div>
        {errors.modes && <p className="text-destructive text-xs">{errors.modes}</p>}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Cena w zł (wpisz tylko długości lekcji, które prowadzisz)</legend>
        <div className="grid grid-cols-3 gap-2">
          {(["45", "60", "90"] as const).map((min) => (
            <div key={min} className="flex flex-col gap-1">
              <label htmlFor={`price${min}`} className="text-muted-foreground text-xs">
                {min} min
              </label>
              <Input id={`price${min}`} name={`price${min}`} inputMode="decimal" placeholder="np. 80" />
            </div>
          ))}
        </div>
        {(errors.price45 || errors.price60 || errors.price90) && (
          <p className="text-destructive text-xs">{errors.price60 ?? errors.price45 ?? errors.price90}</p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Rabat na pakiety (%)</legend>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="package4" className="text-muted-foreground text-xs">
              4 lekcje
            </label>
            <Input id="package4" name="package4" type="number" min={0} max={50} defaultValue={5} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="package8" className="text-muted-foreground text-xs">
              8 lekcji
            </label>
            <Input id="package8" name="package8" type="number" min={0} max={50} defaultValue={10} />
          </div>
        </div>
      </fieldset>

      <FormMessage error={state.error} message={state.message} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Dodawanie…" : "Dodaj przedmiot"}
      </Button>
    </form>
  );
}

function LocationForm({
  address,
  radius,
  needsAddress,
  needsRadius,
}: {
  address: string | null;
  radius: number | null;
  needsAddress: boolean;
  needsRadius: boolean;
}) {
  const [state, action, pending] = useActionState<StepState, FormData>(saveLocation, {});
  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border p-4">
      <h2 className="font-medium">Lekcje stacjonarne</h2>
      {needsAddress ? (
        <Field
          label="Adres lekcji u Ciebie"
          htmlFor="address"
          hint="Uczeń zobaczy go dopiero po opłaceniu lekcji."
          error={state.fieldErrors?.address}
        >
          <Input id="address" name="address" defaultValue={address ?? ""} placeholder="ul. Puławska 1/2" />
        </Field>
      ) : (
        <input type="hidden" name="address" value="" />
      )}
      {needsRadius ? (
        <Field label="Dojeżdżam do ucznia do (km)" htmlFor="travelRadiusKm" error={state.fieldErrors?.travelRadiusKm}>
          <Input id="travelRadiusKm" name="travelRadiusKm" type="number" min={1} max={100} defaultValue={radius ?? 5} />
        </Field>
      ) : (
        <input type="hidden" name="travelRadiusKm" value="0" />
      )}
      <FormMessage error={state.error} message={state.message} />
      <Button type="submit" variant="secondary" disabled={pending}>
        Zapisz
      </Button>
    </form>
  );
}
