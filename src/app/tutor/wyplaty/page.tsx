import { CheckCircle2, CircleAlert, Landmark } from "lucide-react";
import type { Metadata } from "next";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { syncPayoutStatus } from "@/lib/booking/adapters";
import { fetchPayoutStatus } from "@/lib/stripe/connect";
import { stripeConfigured } from "@/lib/stripe/server";
import { createClient } from "@/lib/supabase/server";
import { connectPayouts, openPayoutDashboard } from "./actions";

export const metadata: Metadata = { title: "Wypłaty" };

export default async function PayoutsPage({ searchParams }: PageProps<"/tutor/wyplaty">) {
  const user = await requireRole(["tutor"]);
  const { done, refresh } = await searchParams;
  const supabase = await createClient();

  const load = () =>
    supabase
      .from("tutors")
      .select("stripe_account_id, payouts_enabled, details_submitted, stripe_requirements")
      .eq("id", user.id)
      .single();
  let { data: tutor } = await load();

  // Świeży status prosto ze Stripe (webhook account.updated może nie dotrzeć lokalnie).
  if (tutor?.stripe_account_id && stripeConfigured()) {
    await syncPayoutStatus(await fetchPayoutStatus(tutor.stripe_account_id));
    ({ data: tutor } = await load());
  }

  const configured = stripeConfigured();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Wypłaty</h1>

      {done === "1" && tutor?.payouts_enabled && <FormMessage message="Konto podłączone. Wypłaty są aktywne." />}
      {refresh === "1" && <FormMessage error="Link do formularza wygasł. Kliknij przycisk jeszcze raz." />}
      {!configured && <FormMessage error="Wypłaty są chwilowo niedostępne. Spróbuj później." />}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            {tutor?.payouts_enabled ? (
              <CheckCircle2 className="size-5 text-emerald-600" aria-hidden />
            ) : tutor?.stripe_account_id ? (
              <CircleAlert className="size-5 text-amber-500" aria-hidden />
            ) : (
              <Landmark className="size-5" aria-hidden />
            )}
            <CardTitle>
              {tutor?.payouts_enabled
                ? "Wypłaty aktywne"
                : tutor?.stripe_account_id
                  ? "Dokończ podłączanie konta"
                  : "Podłącz konto do wypłat"}
            </CardTitle>
          </div>
          <CardDescription>
            {tutor?.payouts_enabled
              ? "Pieniądze za lekcję wysyłamy 48 h po lekcji. Tyle czasu uczeń ma na zgłoszenie problemu."
              : tutor?.stripe_account_id
                ? "Stripe potrzebuje jeszcze kilku informacji. Bez tego profil nie jest widoczny w wyszukiwarce."
                : "Dane, dowód i numer konta podajesz w bezpiecznym formularzu Stripe (ok. 5–10 minut). Bez tego profil nie jest widoczny w wyszukiwarce."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {tutor?.payouts_enabled ? (
            <form action={openPayoutDashboard}>
              <Button type="submit" variant="outline" disabled={!configured}>
                Otwórz panel wypłat Stripe
              </Button>
            </form>
          ) : (
            <form action={connectPayouts}>
              <Button type="submit" disabled={!configured}>
                {tutor?.stripe_account_id ? "Kontynuuj w Stripe" : "Podłącz konto do wypłat"}
              </Button>
            </form>
          )}
          <p className="text-muted-foreground text-xs">
            Stripe to licencjonowana instytucja płatnicza. Sprawdza tożsamość, bo wymagają tego przepisy, i przelewa pieniądze.
            My nie przechowujemy numeru Twojego konta ani dokumentów.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
