"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { decideDispute } from "./actions";

const DECISIONS = [
  { value: "refund", label: "Pełny zwrot dla rodzica" },
  { value: "tutor_no_show", label: "Korepetytor nie przyszedł (zwrot + ostrzeżenie)" },
  { value: "partial", label: "Częściowy zwrot, reszta dla korepetytora" },
  { value: "payout", label: "Zgłoszenie bezzasadne, wypłata dla korepetytora" },
];

export function DisputeDecisionForm({ disputeId }: { disputeId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(decideDispute, {});
  const [decision, setDecision] = useState("");
  if (state.message) return <FormMessage message={state.message} />;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="disputeId" value={disputeId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor={`decision-${disputeId}`}>Decyzja</Label>
        <NativeSelect id={`decision-${disputeId}`} name="decision" value={decision} onChange={(e) => setDecision(e.target.value)} required>
          <option value="" disabled>
            Wybierz…
          </option>
          {DECISIONS.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      {decision === "partial" ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`refund-${disputeId}`}>Kwota zwrotu (zł)</Label>
          <Input id={`refund-${disputeId}`} name="refundZl" inputMode="decimal" required />
        </div>
      ) : (
        <input type="hidden" name="refundZl" value="" />
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor={`note-${disputeId}`}>Uzasadnienie (trafi do historii lekcji)</Label>
        <Textarea id={`note-${disputeId}`} name="note" rows={2} required minLength={5} />
      </div>
      <FormMessage error={state.error} />
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? "Zapisywanie…" : "Zapisz decyzję"}
      </Button>
    </form>
  );
}
