"use client";

import { CalendarPlus, Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Prywatny link kalendarza (iCal) z lekcjami: subskrypcja jednym kliknięciem w Google albo Apple,
 * albo kopiowanie adresu (Outlook i inne). Kalendarz odświeża się sam, gdy lekcje się zmieniają.
 */
export function CalendarFeedCard({
  url,
  title,
  description,
  regenerate,
}: {
  url: string;
  title: string;
  description: string;
  regenerate: () => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const webcal = url.replace(/^https?:\/\//, "webcal://");
  const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;

  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="font-medium">{title}</h2>
      <p className="text-muted-foreground text-sm">{description}</p>
      <div className="flex flex-wrap gap-2">
        <a href={google} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}>
          <CalendarPlus aria-hidden /> Dodaj do Google Calendar
        </a>
        <a href={webcal} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <CalendarPlus aria-hidden /> Dodaj do kalendarza Apple
        </a>
      </div>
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
      <p className="text-muted-foreground text-xs">
        Google odświeża subskrybowane kalendarze co kilka godzin, Apple zwykle częściej. Outlook: Dodaj kalendarz → Subskrybuj z
        sieci Web i wklej adres.
      </p>
      <form action={regenerate} className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">Ten adres działa jak hasło. Nie udostępniaj go nikomu.</p>
        <Button type="submit" variant="ghost" size="sm">
          Wygeneruj nowy
        </Button>
      </form>
    </section>
  );
}
