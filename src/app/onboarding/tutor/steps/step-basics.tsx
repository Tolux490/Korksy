"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { CITIES, findCity } from "@/lib/geo";
import { slugify } from "@/lib/slug";
import type { OwnTutor } from "@/lib/tutor-self";
import { saveBasics, type StepState } from "../actions";
import { Field } from "./field";
import { PhotoUpload } from "./photo-upload";

export function StepBasics({ own }: { own: OwnTutor }) {
  const [state, action, pending] = useActionState<StepState, FormData>(saveBasics, {});
  const [citySlug, setCitySlug] = useState(slugify(own.tutor.city));
  const city = findCity(citySlug);
  const errors = state.fieldErrors ?? {};

  return (
    <div className="flex flex-col gap-6">
      <PhotoUpload tutorId={own.tutor.id} name={own.profile.full_name} photoUrl={own.tutor.photo_url} />

      <form action={action} className="flex flex-col gap-4">
        <Field
          label="Imię i nazwisko"
          htmlFor="fullName"
          hint="Na profilu pokażemy tylko imię i pierwszą literę nazwiska."
          error={errors.fullName}
        >
          <Input id="fullName" name="fullName" defaultValue={own.profile.full_name} required autoComplete="name" />
        </Field>

        <Field label="Miasto" htmlFor="city" error={errors.city}>
          <NativeSelect id="city" name="city" value={citySlug} onChange={(e) => setCitySlug(e.target.value)} required>
            <option value="" disabled>
              Wybierz…
            </option>
            {CITIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>

        {city && city.districts.length > 0 && (
          <Field label="Dzielnica" htmlFor="district" hint="Dzięki temu łatwiej znajdą Cię uczniowie z okolicy.">
            <NativeSelect
              id="district"
              name="district"
              key={city.slug}
              defaultValue={city.slug === slugify(own.tutor.city) ? slugify(own.tutor.district) : ""}
            >
              <option value="">Nie podaję</option>
              {city.districts.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}

        <Field
          label="Telefon (opcjonalnie)"
          htmlFor="phone"
          hint="Nie pokazujemy go publicznie."
          error={errors.phone}
        >
          <Input id="phone" name="phone" type="tel" defaultValue={own.profile.phone ?? ""} autoComplete="tel" />
        </Field>

        <FormMessage error={state.error} />
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Zapisywanie…" : "Zapisz i dalej"}
        </Button>
      </form>
    </div>
  );
}
