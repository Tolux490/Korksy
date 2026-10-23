"use client";

import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LEVELS } from "@/lib/levels";
import { addChild } from "./actions";

export function AddChildForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addChild, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.message) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <div className="space-y-2">
        <Label htmlFor="firstName">Imię</Label>
        <Input id="firstName" name="firstName" required maxLength={60} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="level">Poziom</Label>
        <select
          id="level"
          name="level"
          required
          defaultValue=""
          className="border-input bg-background h-8 w-full rounded-lg border px-2.5 text-sm"
        >
          <option value="" disabled>
            Wybierz…
          </option>
          {LEVELS.filter((l) => l.value !== "dorosli").map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="goals">Cel (opcjonalnie)</Label>
        <Input id="goals" name="goals" placeholder="np. poprawa oceny z matematyki" maxLength={1000} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Uwagi dla korepetytora (opcjonalnie)</Label>
        <Input id="notes" name="notes" placeholder="np. dysleksja, lubi przykłady z życia" maxLength={1000} />
      </div>
      <FormMessage {...state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Zapisywanie…" : "Dodaj"}
      </Button>
    </form>
  );
}
