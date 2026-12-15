import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { levelLabel } from "@/lib/levels";
import { createClient } from "@/lib/supabase/server";
import { removeChild } from "./actions";
import { AddChildForm } from "./add-child-form";

export const metadata: Metadata = { title: "Dzieci" };

export default async function ChildrenPage() {
  const user = await requireRole(["parent"]);
  const supabase = await createClient();
  const { data: children } = await supabase
    .from("students")
    .select("id, first_name, level, goals")
    .eq("parent_id", user.id)
    .order("created_at");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Dzieci</h1>
        <p className="text-muted-foreground text-sm">
          Zapisujemy tylko imię i poziom nauki. Nie prosimy o nazwisko, datę urodzenia ani zdjęcie.
        </p>
      </div>

      {children && children.length > 0 && (
        <ul className="flex flex-col gap-3">
          {children.map((child) => (
            <li key={child.id}>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>{child.first_name}</CardTitle>
                  <CardDescription>
                    {levelLabel(child.level)}
                    {child.goals ? ` · ${child.goals}` : ""}
                  </CardDescription>
                  <CardAction>
                    <form action={removeChild}>
                      <input type="hidden" name="id" value={child.id} />
                      <Button type="submit" variant="ghost" size="sm">
                        Usuń
                      </Button>
                    </form>
                  </CardAction>
                </CardHeader>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Dodaj dziecko</CardTitle>
        </CardHeader>
        <div className="px-(--card-spacing)">
          <AddChildForm />
        </div>
      </Card>
    </div>
  );
}
