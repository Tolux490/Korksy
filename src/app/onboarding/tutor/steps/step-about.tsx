"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CONTACT_KIND_MESSAGE, findContactInfo } from "@/lib/contact-info";
import { BIO_MIN_LENGTH } from "@/lib/onboarding";
import type { OwnTutor } from "@/lib/tutor-self";
import { saveAbout, type StepState } from "../actions";
import { Field } from "./field";

export function StepAbout({ own }: { own: OwnTutor }) {
  const [state, action, pending] = useActionState<StepState, FormData>(saveAbout, {});
  const [bio, setBio] = useState(own.tutor.bio ?? "");
  const errors = state.fieldErrors ?? {};
  // podpowiedź na żywo; ostateczną walidację robi serwer i baza
  const bioContact = findContactInfo(bio);

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field
        label="Bio"
        htmlFor="bio"
        error={errors.bio ?? (bioContact ? CONTACT_KIND_MESSAGE[bioContact] : undefined)}
        hint={`${bio.trim().length} / min. ${BIO_MIN_LENGTH} znaków. Napisz, jak prowadzisz lekcje, w czym pomagasz i jakie masz efekty.`}
      >
        <Textarea
          id="bio"
          name="bio"
          rows={7}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          aria-invalid={!!(errors.bio || bioContact)}
          maxLength={4000}
        />
      </Field>
      <Field label="Wykształcenie" htmlFor="education" error={errors.education}>
        <Textarea
          id="education"
          name="education"
          rows={2}
          defaultValue={own.tutor.education ?? ""}
          placeholder="np. Matematyka, Uniwersytet Warszawski"
          maxLength={1000}
        />
      </Field>
      <Field label="Doświadczenie" htmlFor="experience" error={errors.experience}>
        <Textarea
          id="experience"
          name="experience"
          rows={3}
          defaultValue={own.tutor.experience ?? ""}
          placeholder="np. 5 lat, 40 maturzystów, średni wynik 82%"
          maxLength={2000}
        />
      </Field>
      <Field label="Wideo powitalne (opcjonalnie)" htmlFor="videoUrl" error={errors.videoUrl} hint="Link do YouTube.">
        <Input id="videoUrl" name="videoUrl" type="url" defaultValue={own.tutor.video_url ?? ""} placeholder="https://youtu.be/…" />
      </Field>
      <p className="text-muted-foreground text-xs">
        Nie podawaj telefonu, e-maila ani linków. Kontakt udostępniamy po pierwszej opłaconej lekcji.
      </p>
      <FormMessage error={state.error} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Zapisywanie…" : "Zapisz i dalej"}
      </Button>
    </form>
  );
}
