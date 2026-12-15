import { Check, ChevronRight, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { setVacationMode } from "@/app/onboarding/tutor/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { STEPS } from "@/lib/onboarding";
import { getOwnTutor } from "@/lib/tutor-self";
import { ActionForm } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { meetingProvider } from "@/lib/meeting-link";
import { updateMeetingLink } from "./actions";

export const metadata: Metadata = { title: "Mój profil" };

export default async function TutorProfileSettingsPage() {
  const user = await requireRole(["tutor"]);
  const { tutor, progress } = await getOwnTutor(user.id);
  const isActive = tutor.status === "active";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Mój profil</h1>
        {isActive && (
          <Link href={`/korepetytor/${tutor.slug}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <ExternalLink aria-hidden /> Zobacz publiczny profil
          </Link>
        )}
      </div>

      <ul className="flex flex-col divide-y rounded-xl border">
        {STEPS.map((s) => (
          <li key={s.n}>
            <Link href={`/onboarding/tutor/${s.n}`} className="hover:bg-muted/50 flex items-center gap-3 px-4 py-3">
              <span
                className={
                  progress.done[s.n]
                    ? "bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-full"
                    : "flex size-6 items-center justify-center rounded-full border text-xs"
                }
              >
                {progress.done[s.n] ? <Check className="size-3.5" aria-label="gotowe" /> : s.n}
              </span>
              <span className="flex-1">
                <span className="block text-sm font-medium">{s.title}</span>
                <span className="text-muted-foreground block text-xs">{s.description}</span>
              </span>
              <ChevronRight className="text-muted-foreground size-4" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      <ul className="flex flex-col divide-y rounded-xl border">
        {[
          { href: "/tutor/finanse", title: "Finanse", description: "Zarobki, wypłaty, eksport CSV, limit działalności" },
          { href: "/tutor/wyplaty", title: "Wypłaty", description: "Konto Stripe do przelewów za lekcje" },
          { href: "/tutor/plan", title: "Plan Free / Pro", description: "Opłaty platformy i abonament" },
          { href: "/tutor/weryfikacja", title: "Znaczek „Zweryfikowany”", description: "Dokument tożsamości i zaświadczenie z rejestru" },
        ].map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="hover:bg-muted/50 flex items-center gap-3 px-4 py-3">
              <span className="flex-1">
                <span className="block text-sm font-medium">{item.title}</span>
                <span className="text-muted-foreground block text-xs">{item.description}</span>
              </span>
              <ChevronRight className="text-muted-foreground size-4" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      <Card id="lekcje-online">
        <CardHeader>
          <CardTitle>Lekcje online</CardTitle>
          <CardDescription>
            {tutor.meeting_link
              ? `Lekcje online prowadzą do Twojego pokoju (${meetingProvider(tutor.meeting_link) ?? "link"}). Uczeń widzi link tylko przy opłaconej lekcji.`
              : "Każda lekcja online dostaje osobny pokój Jitsi. Jeśli wolisz swój Zoom, Google Meet albo Teams, wklej stały link do swojego pokoju."}
          </CardDescription>
        </CardHeader>
        <ActionForm action={updateMeetingLink} className="flex flex-col gap-3 px-(--card-spacing)">
          <div className="flex flex-col gap-2">
            <Label htmlFor="meetingLink">Mój link do lekcji (opcjonalnie)</Label>
            <Input id="meetingLink" name="meetingLink" type="url" inputMode="url" defaultValue={tutor.meeting_link ?? ""} placeholder="https://zoom.us/j/…  albo  https://meet.google.com/…" maxLength={300} />
            <p className="text-muted-foreground text-xs">Zostaw puste, żeby wrócić do pokoi Jitsi. Zmiana obejmuje też już opłacone lekcje.</p>
          </div>
          <Button type="submit" variant="outline" className="self-start">
            Zapisz link
          </Button>
        </ActionForm>
      </Card>

      {isActive && (
        <Card>
          <CardHeader>
            <CardTitle>Tryb wakacyjny</CardTitle>
            <CardDescription>
              {tutor.vacation_mode
                ? "Twój profil jest ukryty w wyszukiwarce, ale nadal działa pod swoim adresem."
                : "Ukryj profil w wyszukiwarce, gdy nie przyjmujesz nowych uczniów."}
            </CardDescription>
          </CardHeader>
          <form action={setVacationMode} className="px-(--card-spacing)">
            {!tutor.vacation_mode && <input type="hidden" name="vacation" value="on" />}
            <Button type="submit" variant={tutor.vacation_mode ? "default" : "outline"}>
              {tutor.vacation_mode ? "Wracam, pokaż profil" : "Włącz tryb wakacyjny"}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
