import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { requireRole } from "@/lib/auth";
import { formatPLN } from "@/lib/money/split";
import { listStanding, nextWeekday } from "@/lib/standing";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { addDays, toWarsaw, warsawToUtc } from "@/lib/warsaw-time";
import { acceptStandingAction, endStandingAction, skipStandingAction, updateStandingAction } from "./actions";

export const metadata: Metadata = { title: "Stałe terminy" };

const WEEKDAYS_PLURAL = ["poniedziałki", "wtorki", "środy", "czwartki", "piątki", "soboty", "niedziele"];
const WEEKDAYS = ["Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota", "Niedziela"];
const MODE = { online: "online", at_tutor: "u korepetytora", at_student: "u ucznia" } as const;

/** Stałe terminy (co tydzień o tej samej porze): potwierdzenie z płatnością, najbliższe lekcje, zmiana, pominięcie, koniec. */
export default async function StandingPage() {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  const items = await listStanding(await createClient(), user);
  const tomorrow = addDays(toWarsaw(new Date()).date, 1);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Stałe terminy</h1>
        <p className="text-muted-foreground text-sm">
          Ta sama godzina co tydzień, zarezerwowana dla ucznia. Każdą lekcję trzeba opłacić najpóźniej 24 h przed (albo automatycznie z karty), inaczej
          termin się zwalnia.
        </p>
      </div>

      {items.length === 0 && (
        <p className="text-muted-foreground rounded-xl border p-4 text-sm">
          {user.role === "tutor" ? (
            <>
              Brak stałych terminów. Zaproponujesz go w{" "}
              <Link href="/tutor/uczniowie" className="underline">
                karcie ucznia
              </Link>
              .
            </>
          ) : (
            "Brak stałych terminów. Korepetytor może zaproponować stałą godzinę, a Ty potwierdzisz ją tutaj."
          )}
        </p>
      )}

      {items.map((s) => {
        const label = `${WEEKDAYS_PLURAL[s.weekday - 1]} ${s.start}`;
        const payer = s.role === "payer";
        return (
          <section key={s.id} className="flex flex-col gap-3 rounded-xl border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg">{label.charAt(0).toUpperCase() + label.slice(1)}</h2>
              <Badge variant={s.status === "active" && !s.awaitingPayment ? "default" : "secondary"}>
                {s.status === "proposed" ? "propozycja" : s.awaitingPayment ? "czeka na płatność" : "aktywny"}
              </Badge>
            </div>
            <p className="text-sm">
              {s.subject} · {s.duration} min · {MODE[s.mode]} · {payer ? `z ${s.tutorName}, dla: ${s.studentName}` : s.studentName}
              {s.price != null && <span className="text-muted-foreground"> · {formatPLN(s.price)} za lekcję</span>}
            </p>
            {s.note && <p className="text-muted-foreground text-sm">„{s.note}”</p>}

            {s.status === "proposed" && payer && (
              <ActionForm action={acceptStandingAction} className="gap-3">
                <input type="hidden" name="id" value={s.id} />
                <fieldset className="flex flex-col gap-2 text-sm">
                  <legend className="mb-1 font-medium">Jak płacisz za kolejne lekcje?</legend>
                  <label className="flex items-start gap-2">
                    <input type="radio" name="payment" value="auto" defaultChecked className="mt-1" />
                    <span>Automatycznie z karty, 72 h przed każdą lekcją (karta zapisana przy pierwszej płatności)</span>
                  </label>
                  <label className="flex items-start gap-2">
                    <input type="radio" name="payment" value="manual" className="mt-1" />
                    <span>Sam, przed każdą lekcją (BLIK, karta, przelew), najpóźniej 24 h przed. Przypomnimy Ci.</span>
                  </label>
                </fieldset>
                <Button type="submit" className="self-start">
                  Potwierdź i zapłać za pierwszą lekcję
                </Button>
              </ActionForm>
            )}
            {s.status === "proposed" && !payer && <p className="text-muted-foreground text-sm">Czeka na potwierdzenie i pierwszą płatność rodzica.</p>}

            {s.status === "active" && (
              <>
                {s.autoCharge != null && (
                  <p className="text-muted-foreground text-xs">
                    {s.autoCharge ? "Płatność: automatycznie z karty 72 h przed." : "Płatność: rodzic płaci sam, do 24 h przed lekcją."}
                  </p>
                )}
                <ul className="divide-y rounded-lg border text-sm">
                  {s.upcoming.length === 0 && <li className="text-muted-foreground p-3">Kolejne lekcje pojawią się wkrótce.</li>}
                  {s.upcoming.map((l) => (
                    <li key={l.lessonId} className="flex flex-wrap items-center justify-between gap-2 p-3">
                      <Link href={`/${payer ? "panel" : "tutor"}/lekcje/${l.lessonId}`} className="hover:underline">
                        <span className="font-medium">{formatLessonTime(warsawToUtc(l.date, Number(l.start.slice(0, 2)) * 60 + Number(l.start.slice(3, 5))) ?? new Date())}</span>
                        <span className="text-muted-foreground block text-xs">
                          {l.paid ? "opłacona" : l.payBy ? `do opłacenia do ${formatLessonTime(l.payBy)}` : l.statusLabel}
                        </span>
                      </Link>
                      {!l.paid && (
                        <span className="flex items-center gap-2">
                          {payer && (
                            <Link href={`/panel/lekcje/${l.lessonId}`} className="text-sm font-medium underline">
                              Opłać
                            </Link>
                          )}
                          <ActionForm action={skipStandingAction} confirm="Pominąć ten tydzień?">
                            <input type="hidden" name="lessonId" value={l.lessonId} />
                            <button type="submit" className="text-muted-foreground text-xs underline">
                              pomiń
                            </button>
                          </ActionForm>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}

            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Zmień dzień lub godzinę</summary>
              <ActionForm action={updateStandingAction} className="mt-3 gap-3">
                <input type="hidden" name="id" value={s.id} />
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`wd-${s.id}`}>Dzień</Label>
                    <NativeSelect id={`wd-${s.id}`} name="weekday" defaultValue={String(s.weekday)}>
                      {WEEKDAYS.map((d, i) => (
                        <option key={d} value={i + 1}>
                          {d}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`st-${s.id}`}>Godzina</Label>
                    <Input id={`st-${s.id}`} name="start" type="time" step={900} defaultValue={s.start} required />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`fr-${s.id}`}>Od kiedy</Label>
                    <Input id={`fr-${s.id}`} name="from" type="date" min={tomorrow} defaultValue={nextWeekday(tomorrow, s.weekday)} required />
                  </div>
                </div>
                <p className="text-muted-foreground text-xs">Nieopłacone lekcje od tego dnia przeniesiemy, opłacone zostają. Druga strona dostanie powiadomienie.</p>
                <Button type="submit" variant="outline" className="self-start">
                  Zapisz zmianę
                </Button>
              </ActionForm>
            </details>

            <ActionForm
              action={endStandingAction}
              confirm={s.status === "proposed" ? "Na pewno?" : "Zakończyć stały termin? Nieopłacone lekcje znikną, opłacone odbędą się normalnie."}
            >
              <input type="hidden" name="id" value={s.id} />
              <Button type="submit" variant="ghost" size="sm" className="self-start">
                {s.status === "proposed" ? (payer ? "Odrzuć propozycję" : "Wycofaj propozycję") : "Zakończ stały termin"}
              </Button>
            </ActionForm>
          </section>
        );
      })}
    </div>
  );
}
