import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatLessonTime } from "@/lib/time";
import { ActionForm } from "../admin-ui";
import { updateSetting } from "./actions";

export const metadata: Metadata = { title: "Admin: ustawienia" };

/** Wartości biznesowe z tabeli settings (prowizje, okna czasowe, rabaty, limity). */
export default async function AdminSettingsPage() {
  await requireRole(["admin"]);
  const db = createAdminClient();
  const [{ data: settings }, { data: log }] = await Promise.all([
    db.from("settings").select("key, value, description, updated_at").order("key"),
    db
      .from("admin_audit_log")
      .select("id, action, target_id, comment, details, created_at, actor:profiles(full_name)")
      .eq("action", "setting_changed")
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Ustawienia</h1>
        <p className="text-muted-foreground text-sm">
          Wartości w JSON. Kwoty w groszach, stawki w punktach bazowych (1500 = 15%). Każda zmiana trafia do logu z komentarzem.
        </p>
      </div>

      <ul className="flex flex-col gap-3">
        {(settings ?? []).map((s) => {
          const json = JSON.stringify(s.value, null, typeof s.value === "object" && s.value !== null ? 2 : undefined);
          return (
            <li key={s.key} className="rounded-xl border p-4">
              <ActionForm action={updateSetting} className="gap-2">
                <input type="hidden" name="key" value={s.key} />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <code className="text-sm font-medium">{s.key}</code>
                  <span className="text-muted-foreground text-xs">zmienione {formatLessonTime(s.updated_at)}</span>
                </div>
                {s.description && <p className="text-muted-foreground text-xs">{s.description}</p>}
                <div className="grid gap-2 md:grid-cols-[1fr_16rem_auto] md:items-start">
                  {json.includes("\n") ? (
                    <Textarea name="value" defaultValue={json} rows={Math.min(8, json.split("\n").length)} className="font-mono text-xs" aria-label={`Wartość ${s.key}`} />
                  ) : (
                    <Input name="value" defaultValue={json} className="font-mono text-xs" aria-label={`Wartość ${s.key}`} />
                  )}
                  <Input name="comment" placeholder="Dlaczego zmieniasz?" aria-label="Komentarz" />
                  <Button type="submit" variant="outline" size="sm">
                    Zapisz
                  </Button>
                </div>
              </ActionForm>
            </li>
          );
        })}
      </ul>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg">Historia zmian</h2>
        {(log ?? []).length === 0 ? (
          <p className="text-muted-foreground text-sm">Brak zmian.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {(log ?? []).map((l) => {
              const d = l.details as { before?: unknown; after?: unknown };
              return (
                <li key={l.id} className="[overflow-wrap:anywhere]">
                  <code>{l.target_id}</code>: <code className="text-muted-foreground">{JSON.stringify(d.before)}</code> →{" "}
                  <code>{JSON.stringify(d.after)}</code>, powód: {l.comment}{" "}
                  <span className="text-muted-foreground">
                    ({l.actor?.full_name ?? "system"}, {formatLessonTime(l.created_at)})
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
