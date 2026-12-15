"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { BookingKind } from "@/lib/booking/start";
import { levelLabel } from "@/lib/levels";
import { formatPLN } from "@/lib/money/split";
import { MODES } from "@/lib/search-params";
import { cn } from "@/lib/utils";
import { bookLesson } from "./actions";
import { plural } from "@/lib/plural";

interface OfferingOption {
  id: string;
  subject: string;
  modes: string[];
  price: number;
  package4: number | null;
  package8: number | null;
}

interface PackageOption {
  id: string;
  studentId: string;
  offeringId: string;
  left: number;
  total: number;
  validUntil: string;
}

function Choice({
  active,
  onClick,
  label,
  hint,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex flex-col items-start rounded-lg border p-2 text-left",
        active ? "border-primary bg-primary/5" : "hover:bg-muted",
      )}
    >
      <span className="text-sm font-medium">{label}</span>
      {hint && <span className="text-muted-foreground text-xs">{hint}</span>}
    </button>
  );
}

export function BookingForm(props: {
  tutorSlug: string;
  start: string;
  duration: number;
  offerings: OfferingOption[];
  students: { id: string; first_name: string; level: string }[];
  isParent: boolean;
  trialPricePct: number | null;
  trialUsedBy: string[];
  cancellationWindowH: number;
  paymentsEnabled: boolean;
  /** Tryb bez płatności w aplikacji: tylko pojedyncza lekcja, rodzic płaci korepetytorowi bezpośrednio. */
  directPayment: boolean;
  seriesWeeks: number[];
  seriesPlan: { start: string; label: string; free: boolean }[];
  packages: PackageOption[];
  /** Saldo w aplikacji (grosze). */
  walletBalance: number;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(bookLesson, {});
  const [offeringId, setOfferingId] = useState(props.offerings[0].id);
  const [studentId, setStudentId] = useState(props.students[0].id);
  const [kind, setKind] = useState<BookingKind>("single");
  const [mode, setMode] = useState(props.offerings[0].modes[0]);
  const [weeks, setWeeks] = useState(props.seriesWeeks[0]);
  const [seriesPayment, setSeriesPayment] = useState<"upfront" | "weekly">("upfront");

  const offering = props.offerings.find((o) => o.id === offeringId)!;
  const pkg = props.packages.find((p) => p.studentId === studentId && p.offeringId === offeringId);
  const trialAvailable = props.trialPricePct != null && !props.trialUsedBy.includes(studentId);
  const trialPrice = Math.round((offering.price * (props.trialPricePct ?? 100)) / 100);

  // rodzaje dostępne dla wybranego przedmiotu i dziecka
  const kinds: { value: BookingKind; label: string; hint: string }[] = [
    ...(pkg ? [{ value: "from_package" as const, label: "Z pakietu", hint: `zostało ${pkg.left} z ${pkg.total}` }] : []),
    // pierwsza lekcja u korepetytora: zniżka próbna naliczana sama, bez osobnego wyboru (raz na dziecko)
    trialAvailable
      ? {
          value: "trial" as const,
          label: "Pierwsza lekcja",
          hint: props.trialPricePct === 0 ? `gratis zamiast ${formatPLN(offering.price)}` : `${formatPLN(trialPrice)} zamiast ${formatPLN(offering.price)}`,
        }
      : { value: "single" as const, label: "Jedna lekcja", hint: formatPLN(offering.price) },
    ...(props.directPayment
      ? []
      : [
          { value: "series" as const, label: "Co tydzień", hint: "o tej samej godzinie" },
          ...(offering.package4 ? [{ value: "package4" as const, label: "Pakiet 4 lekcji", hint: formatPLN(offering.package4) }] : []),
          ...(offering.package8 ? [{ value: "package8" as const, label: "Pakiet 8 lekcji", hint: formatPLN(offering.package8) }] : []),
        ]),
  ];
  const effectiveKind = kinds.some((k) => k.value === kind) ? kind : trialAvailable ? "trial" : "single";
  const effectiveMode = offering.modes.includes(mode) ? mode : offering.modes[0];
  const isPackage = effectiveKind === "package4" || effectiveKind === "package8";

  const seriesDates = props.seriesPlan.slice(0, weeks);
  const seriesFree = seriesDates.filter((d) => d.free).length;
  const seriesTooShort = effectiveKind === "series" && seriesFree < 2;

  // tylko do podglądu — ostateczną cenę liczy serwer z bazy
  const total =
    effectiveKind === "from_package"
      ? 0
      : effectiveKind === "trial"
        ? trialPrice
        : effectiveKind === "series"
          ? seriesPayment === "upfront"
            ? offering.price * seriesFree
            : offering.price
          : effectiveKind === "package4"
            ? (offering.package4 ?? 0)
            : effectiveKind === "package8"
              ? (offering.package8 ?? 0)
              : offering.price;
  const needsPayment = total > 0;
  const weeklyCard = effectiveKind === "series" && seriesPayment === "weekly";
  // saldo pokrywa całą pojedynczą lekcję albo płatną lekcję próbną
  const walletCovers = !props.directPayment && needsPayment && (effectiveKind === "single" || effectiveKind === "trial") && props.walletBalance >= total;
  const [useWallet, setUseWallet] = useState(true);
  const payWithWallet = walletCovers && useWallet;

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="tutorSlug" value={props.tutorSlug} />
      <input type="hidden" name="start" value={props.start} />
      <input type="hidden" name="duration" value={props.duration} />
      <input type="hidden" name="kind" value={effectiveKind} />
      <input type="hidden" name="mode" value={effectiveMode} />
      {effectiveKind === "series" && (
        <>
          <input type="hidden" name="weeks" value={weeks} />
          <input type="hidden" name="seriesPayment" value={seriesPayment} />
        </>
      )}
      {effectiveKind === "from_package" && pkg && <input type="hidden" name="packageId" value={pkg.id} />}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Przedmiot</legend>
        {props.offerings.map((o) => (
          <label
            key={o.id}
            className={cn(
              "flex cursor-pointer items-center justify-between rounded-lg border p-3 text-sm",
              o.id === offeringId && "border-primary bg-primary/5",
            )}
          >
            <span className="flex items-center gap-2">
              <input
                type="radio"
                name="offeringId"
                value={o.id}
                checked={o.id === offeringId}
                onChange={() => setOfferingId(o.id)}
                className="accent-primary"
              />
              {o.subject}
            </span>
            <span className="font-medium">{formatPLN(o.price)}</span>
          </label>
        ))}
      </fieldset>

      {props.isParent ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="studentId">Dla kogo</Label>
          <NativeSelect id="studentId" name="studentId" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
            {props.students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.first_name} ({levelLabel(s.level)})
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : (
        <input type="hidden" name="studentId" value={studentId} />
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Rodzaj</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {kinds.map((k) => (
            <Choice key={k.value} active={k.value === effectiveKind} onClick={() => setKind(k.value)} label={k.label} hint={k.hint} />
          ))}
        </div>
        {effectiveKind === "from_package" && pkg && (
          <p className="text-muted-foreground text-xs">Pakiet ważny do {pkg.validUntil}. Ta lekcja jest już opłacona w pakiecie.</p>
        )}
        {isPackage && (
          <p className="text-muted-foreground text-xs">
            Ten termin to 1. lekcja pakietu ({formatPLN(Math.floor(total / (effectiveKind === "package4" ? 4 : 8)))} za lekcję zamiast{" "}
            {formatPLN(offering.price)}). Kolejne rezerwujesz z profilu korepetytora bez płacenia. Pakiet jest ważny 60 dni,
            niewykorzystane lekcje zwracamy proporcjonalnie.
          </p>
        )}
      </fieldset>

      {effectiveKind === "series" && (
        <fieldset className="flex flex-col gap-3 rounded-xl border p-4">
          <legend className="px-1 text-sm font-medium">Seria cotygodniowa</legend>
          <div className="flex flex-wrap gap-2">
            {props.seriesWeeks.map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={w === weeks}
                onClick={() => setWeeks(w)}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  w === weeks ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted",
                )}
              >
                {w} tygodni
              </button>
            ))}
          </div>
          <ul className="flex flex-col gap-1 text-sm">
            {seriesDates.map((d) => (
              <li key={d.start} className={cn("first-letter:uppercase", !d.free && "text-muted-foreground")}>
                <span className={cn(!d.free && "line-through")}>{d.label}</span>
                {!d.free && <span className="ml-2 text-xs">termin zajęty, pominiemy go</span>}
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <Choice
              active={seriesPayment === "upfront"}
              onClick={() => setSeriesPayment("upfront")}
              label="Płacę z góry"
              hint={`${formatPLN(offering.price * seriesFree)} za ${seriesFree} ${plural(seriesFree, "lekcję", "lekcje", "lekcji")}`}
            />
            <Choice
              active={seriesPayment === "weekly"}
              onClick={() => setSeriesPayment("weekly")}
              label="Co tydzień z karty"
              hint={`${formatPLN(offering.price)} 72 h przed każdą`}
            />
          </div>
          {weeklyCard && (
            <p className="text-muted-foreground text-xs">
              Teraz płacisz kartą za pierwszą lekcję i zapisujemy kartę. Za kolejne pobierzemy opłatę 72 h przed lekcją. Jeśli się nie uda, zapłacisz w panelu. Bez płatności na 24 h przed lekcją termin przepada.
            </p>
          )}
        </fieldset>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Forma zajęć</legend>
        {offering.modes.length === 1 ? (
          <p className="text-sm">
            {MODES.find((x) => x.value === effectiveMode)?.label}
            <span className="text-muted-foreground"> (jedyna forma dla tego przedmiotu)</span>
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {offering.modes.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={m === effectiveMode}
                onClick={() => setMode(m)}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  m === effectiveMode ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted",
                )}
              >
                {MODES.find((x) => x.value === m)?.label}
              </button>
            ))}
          </div>
        )}
      </fieldset>
      {effectiveMode === "at_tutor" && (
        <p className="text-muted-foreground -mt-3 text-xs">Adres korepetytora zobaczysz po {props.directPayment ? "rezerwacji" : "opłaceniu lekcji"}.</p>
      )}
      {effectiveMode === "at_student" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="address">Adres lekcji</Label>
          <Input id="address" name="address" placeholder="ul. Przykładowa 1/2, Warszawa" required minLength={5} />
          <p className="text-muted-foreground text-xs">Korepetytor zobaczy go dopiero po {props.directPayment ? "rezerwacji" : "opłaceniu"}.</p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">Z czym potrzebujesz pomocy? (opcjonalnie)</Label>
        <Textarea id="notes" name="notes" rows={3} maxLength={2000} placeholder="np. sprawdzian z funkcji w piątek" />
      </div>

      <div className="bg-muted flex flex-col gap-1 rounded-xl p-4 text-sm">
        <div className="flex justify-between">
          <span>{effectiveKind === "from_package" ? "Z pakietu" : weeklyCard ? "Teraz (1. lekcja)" : props.directPayment && needsPayment ? "Płacisz korepetytorowi" : "Do zapłaty"}</span>
          <span className="text-lg font-semibold">{formatPLN(total)}</span>
        </div>
        {props.directPayment ? (
          <p className="text-muted-foreground text-xs">
            {needsPayment
              ? "Nic nie płacisz w aplikacji. Za lekcję płacisz bezpośrednio korepetytorowi (gotówka, BLIK albo przelew), sposób ustalicie na czacie. "
              : ""}
            Odwołanie jest bezpłatne do {props.cancellationWindowH} h przed lekcją.
          </p>
        ) : (
          <p className="text-muted-foreground text-xs">
            Bezpłatne odwołanie do {props.cancellationWindowH} h przed lekcją
            {effectiveKind === "from_package" || isPackage ? " (lekcja wraca do pakietu)" : " (pełny zwrot)"}. Później lekcja
            przepada. Pieniądze trafiają do korepetytora dopiero po lekcji.
          </p>
        )}
      </div>

      {walletCovers && (
        <label className="flex items-start gap-2 rounded-xl border p-3 text-sm">
          <input
            type="checkbox"
            name="useWallet"
            checked={useWallet}
            onChange={(e) => setUseWallet(e.target.checked)}
            className="accent-primary mt-0.5"
          />
          <span>
            Zapłać z salda w aplikacji <span className="text-muted-foreground">(masz {formatPLN(props.walletBalance)})</span>
          </span>
        </label>
      )}

      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" name="consent" required className="accent-primary mt-0.5" />
        <span>
          Żądam rozpoczęcia usługi przed upływem 14 dni na odstąpienie od umowy i przyjmuję do wiadomości, że po
          wykonaniu usługi tracę prawo odstąpienia.
        </span>
      </label>

      <FormMessage error={state.error ?? (seriesTooShort ? "W tym okresie są mniej niż 2 wolne terminy." : undefined)} />
      {needsPayment && !payWithWallet && !props.paymentsEnabled && !props.directPayment && (
        <FormMessage error="Płatności są chwilowo niedostępne. Spróbuj później." />
      )}
      <Button type="submit" size="lg" disabled={pending || seriesTooShort || (needsPayment && !payWithWallet && !props.paymentsEnabled && !props.directPayment)}>
        {pending
          ? "Chwila…"
          : props.directPayment && needsPayment
            ? "Zarezerwuj lekcję"
            : !needsPayment
            ? effectiveKind === "from_package"
              ? "Zarezerwuj z pakietu"
              : "Zarezerwuj lekcję próbną"
            : payWithWallet
              ? `Zapłać z salda (${formatPLN(total)})`
              : `Przejdź do płatności (${formatPLN(total)})`}
      </Button>
      {needsPayment && !payWithWallet && !props.directPayment && (
        <p className="text-muted-foreground -mt-4 text-center text-xs">
          {weeklyCard ? "Karta" : "BLIK, Przelewy24 lub karta"} · bezpieczna płatność Stripe
        </p>
      )}
    </form>
  );
}
