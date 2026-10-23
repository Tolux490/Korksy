"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { answerReschedule, cancelAsTutor, markOutcome, saveLessonNote } from "./actions";

export function OutcomeForm({ lessonId }: { lessonId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(markOutcome, {});
  if (state.message) return <FormMessage message={state.message} />;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="lessonId" value={lessonId} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="outcome" value="attended" disabled={pending}>
          Odbyła się
        </Button>
        <Button type="submit" name="outcome" value="student_no_show" variant="outline" disabled={pending}>
          Uczeń nie przyszedł
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">
        Jeśli uczeń nie przyjdzie, lekcja jest płatna. Jeśli nic nie zaznaczysz, 24 h po końcu uznamy lekcję za odbytą.
      </p>
      <FormMessage error={state.error} />
    </form>
  );
}

export function TutorCancelForm({ lessonId, message, started }: { lessonId: string; message: string; started: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(cancelAsTutor, {});
  const [confirming, setConfirming] = useState(false);
  if (state.message) return <FormMessage message={state.message} />;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="lessonId" value={lessonId} />
      <p className="text-muted-foreground text-sm">{message}</p>
      <FormMessage error={state.error} />
      {confirming ? (
        <div className="flex gap-2">
          <Button type="submit" variant="destructive" disabled={pending}>
            {pending ? "Odwoływanie…" : started ? "Tak, lekcja się nie odbyła" : "Tak, odwołaj"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
            Nie
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" className="self-start" onClick={() => setConfirming(true)}>
          {started ? "Lekcja nie odbyła się z mojej winy" : "Odwołaj lekcję"}
        </Button>
      )}
    </form>
  );
}

export function RescheduleDecision({ lessonId, requestId }: { lessonId: string; requestId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(answerReschedule, {});
  if (state.message) return <FormMessage message={state.message} />;
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="lessonId" value={lessonId} />
      <input type="hidden" name="requestId" value={requestId} />
      <div className="flex gap-2">
        <Button type="submit" name="accept" value="1" disabled={pending}>
          Akceptuję
        </Button>
        <Button type="submit" name="accept" value="0" variant="outline" disabled={pending}>
          Odrzuć
        </Button>
      </div>
      <FormMessage error={state.error} />
    </form>
  );
}

export interface NoteValues {
  topic: string | null;
  went_well: string | null;
  to_improve: string | null;
  homework: string | null;
  progress: number | null;
}

/** Szablon notatki: temat, co poszło dobrze, nad czym pracować, zadanie domowe, postęp 1–5 (+ prywatna). */
export function LessonNoteForm({ lessonId, note, privateNote }: { lessonId: string; note: NoteValues | null; privateNote: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveLessonNote, {});
  const field = (name: string, label: string, value: string | null, rows = 2) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${name}-${lessonId}`}>{label}</Label>
      <Textarea id={`${name}-${lessonId}`} name={name} rows={rows} defaultValue={value ?? ""} maxLength={2000} />
    </div>
  );
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="lessonId" value={lessonId} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`topic-${lessonId}`}>Temat</Label>
        <Input id={`topic-${lessonId}`} name="topic" defaultValue={note?.topic ?? ""} maxLength={200} placeholder="np. funkcja kwadratowa" />
      </div>
      {field("wentWell", "Co poszło dobrze", note?.went_well ?? null)}
      {field("toImprove", "Nad czym pracować", note?.to_improve ?? null)}
      {field("homework", "Zadanie domowe", note?.homework ?? null)}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`progress-${lessonId}`}>Postęp (1–5)</Label>
        <NativeSelect id={`progress-${lessonId}`} name="progress" defaultValue={note?.progress?.toString() ?? ""} className="w-32">
          <option value="">bez oceny</option>
          {[1, 2, 3, 4, 5].map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`private-${lessonId}`}>Notatka prywatna (widzisz tylko Ty)</Label>
        <Textarea id={`private-${lessonId}`} name="privateNote" rows={2} defaultValue={privateNote ?? ""} maxLength={4000} />
      </div>
      <FormMessage {...state} />
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? "Zapisywanie…" : note ? "Zapisz zmiany" : "Zapisz notatkę"}
      </Button>
    </form>
  );
}
