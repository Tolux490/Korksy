"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { LEVELS } from "@/lib/levels";
import { acceptInvite } from "./actions";

export function AcceptInviteForm({ code, students }: { code: string; students: { id: string; first_name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(acceptInvite, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="code" value={code} />
      {students.length > 0 ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="studentId">Kto będzie się uczył?</Label>
          <NativeSelect id="studentId" name="studentId" defaultValue={students[0].id}>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.first_name}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="firstName">Imię ucznia</Label>
            <Input id="firstName" name="firstName" required maxLength={60} />
            <p className="text-muted-foreground text-xs">Wystarczy imię. Nie podawaj nazwiska ani daty urodzenia.</p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="level">Poziom</Label>
            <NativeSelect id="level" name="level" defaultValue="" required>
              <option value="" disabled>
                Wybierz…
              </option>
              {LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </>
      )}
      <FormMessage error={state.error} />
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Zapisywanie…" : "Przyjmij zaproszenie"}
      </Button>
    </form>
  );
}
