"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SignupRole } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { InterestPicker } from "@/components/interest-picker";
import { type FormState, signUp } from "../actions";

export const ROLE_OPTIONS: { value: SignupRole; title: string; description: string }[] = [
  { value: "parent", title: "Rodzic", description: "Rezerwuję lekcje dla dziecka" },
  { value: "adult_student", title: "Uczeń (18+)", description: "Rezerwuję lekcje dla siebie" },
  { value: "tutor", title: "Korepetytor", description: "Chcę uczyć i zarabiać na lekcjach" },
];

export function SignUpForm({ initialRole, next, subjects }: { initialRole: SignupRole; next?: string; subjects: { slug: string; name: string }[] }) {
  const [role, setRole] = useState<SignupRole>(initialRole);
  const [state, action, pending] = useActionState<FormState, FormData>(signUp, {});

  if (state.message) return <FormMessage message={state.message} />;

  return (
    <form action={action} className="flex flex-col gap-5">
      {next && <input type="hidden" name="next" value={next} />}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Kim jesteś?</legend>
        {ROLE_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
              role === option.value ? "border-primary bg-primary/5" : "hover:bg-muted",
            )}
          >
            <input
              type="radio"
              name="role"
              value={option.value}
              checked={role === option.value}
              onChange={() => setRole(option.value)}
              className="accent-primary mt-1"
            />
            <span>
              <span className="block text-sm font-medium">{option.title}</span>
              <span className="text-muted-foreground block text-xs">{option.description}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {role !== "tutor" && <InterestPicker subjects={subjects} legend={role === "parent" ? "Z czego dziecko potrzebuje korepetycji?" : "Z czego potrzebujesz korepetycji?"} />}

      <div className="space-y-2">
        <Label htmlFor="fullName">Imię i nazwisko</Label>
        <Input id="fullName" name="fullName" autoComplete="name" required minLength={2} maxLength={120} />
        {role === "tutor" && (
          <p className="text-muted-foreground text-xs">Na profilu pokażemy tylko imię i pierwszą literę nazwiska.</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Hasło</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        <p className="text-muted-foreground text-xs">Co najmniej 8 znaków.</p>
      </div>

      <div className="flex flex-col gap-3 text-sm">
        <label className="flex items-start gap-2">
          <input type="checkbox" name="adultAndTerms" required className="accent-primary mt-1" />
          <span>
            Mam ukończone 18 lat i akceptuję{" "}
            <a href="/regulamin" target="_blank" className="underline underline-offset-4">
              regulamin
            </a>{" "}
            oraz{" "}
            <a href="/polityka-prywatnosci" target="_blank" className="underline underline-offset-4">
              politykę prywatności
            </a>
            .
            {role === "parent" && " Konto dla dziecka założysz później w panelu."}
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" name="marketing" className="accent-primary mt-1" />
          <span className="text-muted-foreground">Chcę dostawać e-maile o nowościach (opcjonalnie).</span>
        </label>
      </div>

      <FormMessage error={state.error} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Zakładanie konta…" : "Załóż konto"}
      </Button>
    </form>
  );
}
