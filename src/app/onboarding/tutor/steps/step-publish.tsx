"use client";

import { Landmark } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import type { OwnTutor } from "@/lib/tutor-self";
import { publishProfile, type StepState } from "../actions";

const TRIAL_OPTIONS = [
  { value: "none", label: "Bez lekcji próbnej" },
  { value: "0", label: "Darmowa (1 na ucznia)" },
  { value: "50", label: "Za pół ceny" },
  { value: "100", label: "W normalnej cenie" },
];

export function StepPublish({ own, onlinePayments }: { own: OwnTutor; onlinePayments: boolean }) {
  const [state, action, pending] = useActionState<StepState, FormData>(publishProfile, {});
  const { tutor, progress } = own;
  const trialDefault = tutor.trial_price_pct == null ? "none" : String(tutor.trial_price_pct);
  const isActive = tutor.status === "active";

  return (
    <form action={action} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Bezpłatne odwołanie przez ucznia</legend>
        <div className="flex gap-2">
          {[12, 24, 48].map((h) => (
            <label key={h} className="flex-1 cursor-pointer">
              <input
                type="radio"
                name="cancellationWindowH"
                value={h}
                defaultChecked={tutor.cancellation_window_h === h}
                className="peer sr-only"
              />
              <span className="peer-checked:border-primary peer-checked:bg-primary/5 block rounded-lg border p-2 text-center text-sm">
                {h} h przed
              </span>
            </label>
          ))}
        </div>
        <p className="text-muted-foreground text-xs">
          Jeśli uczeń odwoła lekcję później, lekcja jest płatna. Najczęściej wybierane: 24 h.
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Lekcja próbna</legend>
        <div className="grid grid-cols-2 gap-2">
          {TRIAL_OPTIONS.map((o) => (
            <label key={o.value} className="cursor-pointer">
              <input type="radio" name="trial" value={o.value} defaultChecked={trialDefault === o.value} className="peer sr-only" />
              <span className="peer-checked:border-primary peer-checked:bg-primary/5 block rounded-lg border p-2 text-center text-sm">
                {o.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {onlinePayments ? (
        <div className="bg-muted flex items-start gap-3 rounded-xl p-4 text-sm">
          <Landmark className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">
              Konto do wypłat (Stripe): {tutor.payouts_enabled ? "podłączone ✓" : "niepodłączone"}
            </p>
            <p className="text-muted-foreground">
              {tutor.payouts_enabled
                ? "Wypłaty trafią na Twoje konto 48 h po każdej lekcji."
                : "Bez tego profil nie pojawi się w wyszukiwarce. Możesz opublikować profil teraz, a konto podłączyć zaraz potem."}
            </p>
            {!tutor.payouts_enabled && (
              <Link href="/tutor/wyplaty" className="mt-1 inline-block underline underline-offset-4">
                Podłącz konto do wypłat
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-muted flex items-start gap-3 rounded-xl p-4 text-sm">
          <Landmark className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Płatności: bezpośrednio od ucznia</p>
            <p className="text-muted-foreground">
              W wersji testowej uczniowie płacą Ci bezpośrednio (gotówka, BLIK albo przelew), a my nie pobieramy prowizji. Konta do wypłat nie musisz teraz podłączać.
            </p>
          </div>
        </div>
      )}

      {progress.missing.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm">
          <p className="font-medium">Zanim opublikujesz:</p>
          <ul className="mt-1 list-disc pl-5">
            {progress.missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="terms" required className="accent-primary mt-1" defaultChecked={isActive} />
        <span>
          Akceptuję{" "}
          <a href="/regulamin" target="_blank" className="underline underline-offset-4">
            regulamin
          </a>
          , w tym zasady dla korepetytorów i płatności w aplikacji.
        </span>
      </label>

      <FormMessage error={state.error} />
      <Button type="submit" size="lg" disabled={pending || !progress.canPublish}>
        {pending ? "Zapisywanie…" : isActive ? "Zapisz zmiany" : "Opublikuj profil"}
      </Button>
    </form>
  );
}
