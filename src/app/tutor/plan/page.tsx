import { Check } from "lucide-react";
import type { Metadata } from "next";
import { FormMessage } from "@/components/form-message";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { computeSplit, formatPLN, introEndsAt } from "@/lib/money/split";
import { getSettings } from "@/lib/settings";
import { stripeConfigured } from "@/lib/stripe/server";
import { refreshTutorSubscriptions } from "@/lib/stripe/subscriptions";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatLessonTime } from "@/lib/time";
import { manageSubscription, subscribePro } from "./actions";

export const metadata: Metadata = { title: "Plan" };

const EXAMPLE_PRICE = 8000;

/** Plan Free / Pro (SPEC.md "Plany korepetytora"). Stawki z tabeli settings. */
export default async function TutorPlanPage({ searchParams }: PageProps<"/tutor/plan">) {
  const user = await requireRole(["tutor"]);
  const { sukces } = await searchParams;
  const configured = stripeConfigured();
  // stan subskrypcji prosto ze Stripe (lokalnie webhook może nie dotrzeć)
  if (configured) await refreshTutorSubscriptions(user.id).catch((e) => console.error("Subskrypcja:", e));

  const supabase = await createClient();
  const [{ data: tutor }, settings] = await Promise.all([
    supabase.from("tutors").select("plan, plan_renews_at, intro_started_at").eq("id", user.id).single(),
    getSettings(),
  ]);
  const { data: priceRow } = await supabase.from("settings").select("value").eq("key", "pro_monthly_price_grosze").single();
  const proPrice = Number(priceRow?.value ?? 9900);
  const isPro = tutor?.plan === "pro";

  const fee = (plan: "free" | "pro", source: "marketplace" | "own") =>
    computeSplit(EXAMPLE_PRICE, plan, source, settings.fees).platformFee;
  const savingPerLesson = fee("free", "marketplace") - fee("pro", "marketplace");
  const savingOwn = fee("free", "own") - fee("pro", "own");
  const breakEven = savingPerLesson > 0 ? Math.ceil(proPrice / savingPerLesson) : null;
  const breakEvenOwn = savingOwn > 0 ? Math.ceil(proPrice / savingOwn) : null;
  const pct = (bps: number) => `${(bps / 100).toString().replace(".", ",")}%`;
  const cost = settings.stripe_fee_estimate;
  const costLabel = `${pct(cost.rate_bps)} + ${formatPLN(cost.fixed_grosze)}`;
  const introEnd = introEndsAt(tutor?.intro_started_at ?? null, settings.intro_offer);
  const benefits = [
    `prowizja ${pct(settings.fees.pro_marketplace.rate_bps)} zamiast ${pct(settings.fees.free_marketplace.rate_bps)} od uczniów z wyszukiwarki`,
    `własni uczniowie bez prowizji, tylko koszt płatności (${pct(settings.fees.pro_own.rate_bps)} + ${formatPLN(settings.fees.pro_own.fixed_grosze)})`,
    "wyróżnienie w wynikach wyszukiwania",
    "faktury za abonament w panelu Stripe",
  ];

  const rows = [
    { label: "Abonament", free: "0 zł", pro: `${formatPLN(proPrice)} / mies.` },
    { label: `Opłata od lekcji ${formatPLN(EXAMPLE_PRICE)}, uczeń z wyszukiwarki`, free: formatPLN(fee("free", "marketplace")), pro: formatPLN(fee("pro", "marketplace")) },
    { label: `Opłata od lekcji ${formatPLN(EXAMPLE_PRICE)}, Twój własny uczeń`, free: formatPLN(fee("free", "own")), pro: formatPLN(fee("pro", "own")) },
    { label: "Wyróżnienie w wynikach wyszukiwania", free: "nie", pro: "tak" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Plan</h1>
        <Badge variant={isPro ? "default" : "secondary"}>{isPro ? "Pro" : "Free"}</Badge>
      </div>

      {!settings.online_payments && (
        <div className="rounded-xl border border-emerald-600/30 bg-emerald-500/10 p-4 text-sm">
          <p className="font-medium">Wersja testowa: bez prowizji</p>
          <p className="text-muted-foreground">
            Teraz uczniowie płacą Ci bezpośrednio, a my nie pobieramy żadnych opłat. Plan Pro nie jest Ci teraz potrzebny.
          </p>
        </div>
      )}

      {introEnd && (
        <div className="rounded-xl border border-emerald-600/30 bg-emerald-500/10 p-4 text-sm">
          <p className="font-medium">Okres startowy: bez prowizji do {formatDate(introEnd.toISOString())}</p>
          <p className="text-muted-foreground mt-1">
            Za lekcje zarezerwowane do tego dnia płacisz tylko koszt płatności ({costLabel} od lekcji), w planie Free i Pro. Plan Pro
            ma sens dopiero po okresie startowym.
          </p>
        </div>
      )}

      {sukces === "1" && isPro && <FormMessage message="Masz plan Pro. Niższe opłaty obowiązują dla lekcji opłaconych od teraz." />}
      {!configured && <FormMessage error="Płatności są chwilowo niedostępne." />}

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted-foreground border-b text-left text-xs">
              <th className="p-3 font-normal" />
              <th className="p-3 font-normal">Free</th>
              <th className="p-3 font-normal">Pro</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b last:border-0">
                <td className="p-3">{r.label}</td>
                <td className="p-3">{r.free}</td>
                <td className="p-3 font-medium">{r.pro}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {breakEven && (
        <p className="text-muted-foreground text-sm">
          Przy lekcjach po {formatPLN(EXAMPLE_PRICE)} Pro opłaca się od ok. <span className="text-foreground font-medium">{breakEven} lekcji miesięcznie</span>{" "}
          z uczniami z wyszukiwarki{breakEvenOwn ? ` albo ${breakEvenOwn} lekcji z własnymi uczniami` : ""}. Przy mieszance obu wystarczy mniej.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{isPro ? "Abonament Pro aktywny" : "Przejdź na Pro"}</CardTitle>
          <CardDescription>
            {isPro
              ? tutor?.plan_renews_at
                ? `Następne odnowienie: ${formatLessonTime(tutor.plan_renews_at)}. Anulowanie działa od końca opłaconego okresu.`
                : "Anulowanie działa od końca opłaconego okresu."
              : "Płacisz kartą co miesiąc przez Stripe. Możesz zrezygnować w każdej chwili, a Pro zostaje do końca opłaconego okresu."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ul className="flex flex-col gap-1 text-sm">
            {benefits.map((b) => (
              <li key={b} className="flex items-center gap-2">
                <Check className="size-4 text-emerald-600" aria-hidden /> {b}
              </li>
            ))}
          </ul>
          <form action={isPro ? manageSubscription : subscribePro}>
            <Button type="submit" variant={isPro ? "outline" : "default"} disabled={!configured}>
              {isPro ? "Zarządzaj abonamentem" : `Przejdź na Pro (${formatPLN(proPrice)} / mies.)`}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
