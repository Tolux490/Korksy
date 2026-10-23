"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/form-message";
import { cn } from "@/lib/utils";

/**
 * Formularz jednej akcji serwera: pola i przyciski jako dzieci, komunikat pod spodem.
 * `confirm` — pytanie przed wysłaniem (akcje nieodwracalne).
 */
export function ActionForm({
  action,
  children,
  className,
  confirm,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <form
      action={formAction}
      className={cn("flex flex-col gap-2", className)}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      <FormMessage {...state} />
    </form>
  );
}
