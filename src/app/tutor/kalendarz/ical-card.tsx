"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { regenerateIcalToken } from "./actions";

/** Adres do subskrypcji w Google/Apple Calendar (jednokierunkowy eksport, SPEC.md "Kalendarz"). */
export function IcalCard({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="font-medium">Twoje lekcje w Google Calendar</h2>
      <p className="text-muted-foreground text-sm">
        W Google Calendar wybierz <em>Inne kalendarze → Z adresu URL</em> i wklej ten adres. Lekcje pojawią się
        automatycznie (odświeżanie co kilka godzin, zależnie od Google).
      </p>
      <div className="flex gap-2">
        <Input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Adres kalendarza iCal" />
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Skopiowano" : "Kopiuj"}
        </Button>
      </div>
      <form action={regenerateIcalToken} className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">Ten adres działa jak hasło. Nie udostępniaj go nikomu.</p>
        <Button type="submit" variant="ghost" size="sm">
          Wygeneruj nowy
        </Button>
      </form>
    </section>
  );
}
