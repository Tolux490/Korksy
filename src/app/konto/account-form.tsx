"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateAccount } from "./actions";

export interface AccountValues {
  fullName: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  marketing: boolean;
}

export function AccountForm({ values, minor }: { values: AccountValues; minor: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateAccount, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="fullName">Imię i nazwisko</Label>
        <Input id="fullName" name="fullName" defaultValue={values.fullName} required minLength={2} maxLength={120} autoComplete="name" />
        <p className="text-muted-foreground text-xs">Korepetytorzy widzą tylko imię i pierwszą literę nazwiska.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" value={values.email ?? ""} disabled />
      </div>
      {!minor && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="phone">Telefon (opcjonalnie)</Label>
              <Input id="phone" name="phone" type="tel" defaultValue={values.phone ?? ""} maxLength={20} autoComplete="tel" placeholder="+48 600 000 000" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="city">Miasto (opcjonalnie)</Label>
              <Input id="city" name="city" defaultValue={values.city ?? ""} maxLength={80} autoComplete="address-level2" />
            </div>
          </div>
          <p className="text-muted-foreground -mt-2 text-xs">
            Nie pokazujemy telefonu korepetytorom. Rozmawiacie przez czat w aplikacji.
          </p>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="marketing" defaultChecked={values.marketing} className="mt-0.5" />
            <span>Chcę dostawać e-maile o nowościach i promocjach. Zgodę możesz wycofać w każdej chwili.</span>
          </label>
        </>
      )}
      <FormMessage {...state} />
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? "Zapisywanie…" : "Zapisz zmiany"}
      </Button>
    </form>
  );
}
