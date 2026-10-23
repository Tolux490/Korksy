"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { type FormState, sendMagicLink, signIn, signInWithGoogle } from "../actions";

export function LoginForms({ next, initialError, google }: { next: string; initialError?: string; google: boolean }) {
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [passwordState, passwordAction, passwordPending] = useActionState<FormState, FormData>(signIn, {
    error: initialError,
  });
  const [magicState, magicAction, magicPending] = useActionState<FormState, FormData>(sendMagicLink, {});

  return (
    <div className="flex flex-col gap-6">
      {/* przycisk tylko, gdy logowanie Google jest włączone w Supabase */}
      {google && (
        <>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <Button type="submit" variant="outline" size="lg" className="w-full">
              Kontynuuj z Google
            </Button>
          </form>

          <div className="flex items-center gap-3">
            <Separator className="flex-1" />
            <span className="text-muted-foreground text-xs">albo przez e-mail</span>
            <Separator className="flex-1" />
          </div>
        </>
      )}

      {mode === "password" ? (
        <form action={passwordAction} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Hasło</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <FormMessage {...passwordState} />
          <Button type="submit" size="lg" disabled={passwordPending}>
            {passwordPending ? "Logowanie…" : "Zaloguj się"}
          </Button>
          <Button type="button" variant="link" onClick={() => setMode("magic")}>
            Zaloguj się linkiem z e-maila
          </Button>
        </form>
      ) : (
        <form action={magicAction} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <div className="space-y-2">
            <Label htmlFor="magic-email">E-mail</Label>
            <Input id="magic-email" name="email" type="email" autoComplete="email" required />
          </div>
          <FormMessage {...magicState} />
          <Button type="submit" size="lg" disabled={magicPending}>
            {magicPending ? "Wysyłanie…" : "Wyślij link do logowania"}
          </Button>
          <Button type="button" variant="link" onClick={() => setMode("password")}>
            Zaloguj się hasłem
          </Button>
        </form>
      )}
    </div>
  );
}
