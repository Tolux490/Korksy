"use client";

import { Copy } from "lucide-react";
import { useActionState, useState } from "react";
import { ActionForm } from "@/app/admin/admin-ui";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { changeRole, passwordResetLink, type ResetState, suspendUser, unsuspendUser, restoreDeletedAccount } from "../actions";

export function SuspendForm({ userId, suspended }: { userId: string; suspended: boolean }) {
  return (
    <ActionForm
      action={suspended ? unsuspendUser : suspendUser}
      confirm={suspended ? undefined : "Zawiesić konto? Użytkownik zostanie wylogowany i nie zaloguje się ponownie."}
    >
      <input type="hidden" name="userId" value={userId} />
      <Label htmlFor="suspend-reason">Powód (do logu)</Label>
      <Input id="suspend-reason" name="reason" required minLength={5} maxLength={1000} />
      <Button type="submit" variant={suspended ? "outline" : "destructive"} className="self-start">
        {suspended ? "Odwieś konto" : "Zawieś konto"}
      </Button>
    </ActionForm>
  );
}

const ROLE_OPTIONS = [
  { value: "parent", label: "Rodzic" },
  { value: "adult_student", label: "Uczeń 18+" },
  { value: "tutor", label: "Korepetytor" },
  { value: "admin", label: "Admin" },
];

export function RoleForm({ userId, role }: { userId: string; role: string }) {
  return (
    <ActionForm action={changeRole} confirm="Zmienić rolę konta?">
      <input type="hidden" name="userId" value={userId} />
      <Label htmlFor="role">Nowa rola</Label>
      <NativeSelect id="role" name="role" defaultValue={role} className="w-48">
        {ROLE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
      <Label htmlFor="role-reason">Powód (do logu)</Label>
      <Input id="role-reason" name="reason" required minLength={5} maxLength={1000} />
      <Button type="submit" variant="outline" className="self-start">
        Zmień rolę
      </Button>
    </ActionForm>
  );
}

export function ResetLinkForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(passwordResetLink, {});
  const [copied, setCopied] = useState(false);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="userId" value={userId} />
      <Button type="submit" variant="outline" className="self-start" disabled={pending}>
        {pending ? "Generowanie…" : "Wygeneruj link do ustawienia hasła"}
      </Button>
      {state.link && (
        <div className="flex items-center gap-2">
          <Input readOnly value={state.link} aria-label="Link do resetu hasła" className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Kopiuj link"
            onClick={async () => {
              await navigator.clipboard.writeText(state.link!);
              setCopied(true);
            }}
          >
            <Copy />
          </Button>
        </div>
      )}
      <FormMessage {...state} message={copied ? "Skopiowano." : state.message} />
    </form>
  );
}

export function RestoreAccountForm({ userId }: { userId: string }) {
  return (
    <ActionForm action={restoreDeletedAccount} confirm="Przywrócić konto? Użytkownik znowu będzie mógł się zalogować.">
      <input type="hidden" name="userId" value={userId} />
      <Label htmlFor="restore-reason">Powód (do logu)</Label>
      <Input id="restore-reason" name="reason" required minLength={5} maxLength={1000} />
      <Button type="submit" variant="outline" className="self-start">
        Przywróć konto
      </Button>
    </ActionForm>
  );
}
