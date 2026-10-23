"use client";

import { useActionState, useEffect, useState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { DaySlots } from "@/lib/slots";
import { APP_TIME_ZONE } from "@/lib/time";
import { cancelAsPayer, payScheduledLesson, payScheduledLessonWithWallet, proposeNewTime, reportProblem, submitLessonReview } from "./actions";

export function PayLessonForm({ lessonId, label, walletLabel }: { lessonId: string; label: string; walletLabel?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(payScheduledLesson, {});
  const [walletState, walletAction, walletPending] = useActionState<FormState, FormData>(payScheduledLessonWithWallet, {});
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {walletLabel && (
          <form action={walletAction}>
            <input type="hidden" name="lessonId" value={lessonId} />
            <Button type="submit" disabled={walletPending || pending}>
              {walletPending ? "Płacenie…" : walletLabel}
            </Button>
          </form>
        )}
        <form action={action}>
          <input type="hidden" name="lessonId" value={lessonId} />
          <Button type="submit" variant={walletLabel ? "outline" : "default"} disabled={pending || walletPending}>
            {pending ? "Otwieranie płatności…" : label}
          </Button>
        </form>
      </div>
      <FormMessage error={state.error ?? walletState.error} />
    </div>
  );
}

/**
 * refundChoice: przy zwrocie pieniędzy rodzic wybiera saldo (od razu, domyślnie) albo kartę / konto (kilka dni).
 * Lekcja opłacona saldem wraca zawsze na saldo — wtedy wyboru nie pokazujemy.
 */
export function CancelForm({
  lessonId,
  message,
  severe,
  refundChoice,
}: {
  lessonId: string;
  message: string;
  severe: boolean;
  refundChoice: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(cancelAsPayer, {});
  const [confirming, setConfirming] = useState(false);
  if (state.message) return <FormMessage message={state.message} />;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="lessonId" value={lessonId} />
      <p className={severe ? "text-sm text-amber-700 dark:text-amber-400" : "text-muted-foreground text-sm"}>{message}</p>
      {refundChoice ? (
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 font-medium">Dokąd oddać pieniądze?</legend>
          <label className="flex items-start gap-2">
            <input type="radio" name="refundTo" value="wallet" defaultChecked className="accent-primary mt-1" />
            <span>
              Na saldo w aplikacji <span className="text-muted-foreground">(od razu, zapłacisz nim za kolejną lekcję)</span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="refundTo" value="card" className="accent-primary mt-1" />
            <span>
              Na kartę albo konto <span className="text-muted-foreground">(do kilku dni roboczych)</span>
            </span>
          </label>
        </fieldset>
      ) : (
        <input type="hidden" name="refundTo" value="wallet" />
      )}
      <FormMessage error={state.error} />
      {confirming ? (
        <div className="flex gap-2">
          <Button type="submit" variant="destructive" disabled={pending}>
            {pending ? "Odwoływanie…" : "Tak, odwołaj lekcję"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
            Nie
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" className="self-start" onClick={() => setConfirming(true)}>
          Odwołaj lekcję
        </Button>
      )}
    </form>
  );
}

const optionLabel = new Intl.DateTimeFormat("pl-PL", {
  timeZone: APP_TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** Propozycja nowego terminu z wolnych slotów korepetytora (najbliższe 2 tygodnie). */
export function RescheduleForm({
  lessonId,
  tutorSlug,
  duration,
  today,
}: {
  lessonId: string;
  tutorSlug: string;
  duration: number;
  today: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(proposeNewTime, {});
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<string[] | null>(null);

  useEffect(() => {
    if (!open || slots) return;
    const controller = new AbortController();
    fetch(`/api/tutors/${tutorSlug}/slots?duration=${duration}&from=${today}&days=14`, { signal: controller.signal })
      .then((r) => r.json() as Promise<{ days: DaySlots[] }>)
      .then((body) => setSlots(body.days.flatMap((d) => d.slots)))
      .catch(() => {
        if (!controller.signal.aborted) setSlots([]);
      });
    return () => controller.abort();
  }, [open, slots, tutorSlug, duration, today]);

  if (state.message) return <FormMessage message={state.message} />;
  if (!open) {
    return (
      <Button type="button" variant="outline" className="self-start" onClick={() => setOpen(true)}>
        Zaproponuj inny termin
      </Button>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="lessonId" value={lessonId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="newStart">Nowy termin</Label>
        <NativeSelect id="newStart" name="newStart" required defaultValue="" disabled={!slots}>
          <option value="" disabled>
            {slots === null ? "Ładowanie terminów…" : slots.length ? "Wybierz…" : "Brak wolnych terminów w najbliższych 2 tygodniach"}
          </option>
          {(slots ?? []).map((iso) => (
            <option key={iso} value={iso}>
              {optionLabel.format(new Date(iso))}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="message">Wiadomość (opcjonalnie)</Label>
        <Textarea id="message" name="message" rows={2} maxLength={500} />
      </div>
      <p className="text-muted-foreground text-xs">Korepetytor musi zaakceptować zmianę. Do tego czasu obowiązuje obecny termin.</p>
      <FormMessage error={state.error} />
      <Button type="submit" className="self-start" disabled={pending || !slots?.length}>
        Wyślij propozycję
      </Button>
    </form>
  );
}

const REASONS = [
  { value: "tutor_no_show", label: "Korepetytor nie przyszedł albo się nie połączył" },
  { value: "lesson_quality", label: "Lekcja nie odbyła się tak, jak powinna" },
  { value: "technical", label: "Problemy techniczne" },
  { value: "other", label: "Inny powód" },
];

export function DisputeForm({ lessonId, deadline }: { lessonId: string; deadline: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(reportProblem, {});
  const [open, setOpen] = useState(false);
  if (state.message) return <FormMessage message={state.message} />;
  if (!open) {
    return (
      <Button type="button" variant="outline" className="self-start" onClick={() => setOpen(true)}>
        Zgłoś problem
      </Button>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="lessonId" value={lessonId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="reason">Co się stało?</Label>
        <NativeSelect id="reason" name="reason" required defaultValue="">
          <option value="" disabled>
            Wybierz…
          </option>
          {REASONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="description">Opis</Label>
        <Textarea id="description" name="description" rows={3} required minLength={10} maxLength={2000} />
      </div>
      <p className="text-muted-foreground text-xs">
        Zgłoszenie możesz wysłać do {deadline}. Wypłata dla korepetytora zostanie wstrzymana do decyzji zespołu.
      </p>
      <FormMessage error={state.error} />
      <Button type="submit" className="self-start" disabled={pending}>
        Wyślij zgłoszenie
      </Button>
    </form>
  );
}

export function ReviewForm({ lessonId }: { lessonId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitLessonReview, {});
  const [rating, setRating] = useState(0);
  if (state.message) return <FormMessage message={state.message} />;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="lessonId" value={lessonId} />
      <input type="hidden" name="rating" value={rating || ""} />
      <div className="flex gap-1" role="radiogroup" aria-label="Ocena">
        {[1, 2, 3, 4, 5].map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={r === rating}
            aria-label={`${r} z 5`}
            onClick={() => setRating(r)}
            className={r <= rating ? "text-2xl text-amber-400" : "text-muted-foreground text-2xl"}
          >
            ★
          </button>
        ))}
      </div>
      <Textarea name="text" rows={3} maxLength={2000} placeholder="Co było dobre? Co można poprawić? (opcjonalnie)" aria-label="Opinia" />
      <FormMessage error={state.error} />
      <Button type="submit" className="self-start" disabled={pending || !rating}>
        Wyślij opinię
      </Button>
    </form>
  );
}
