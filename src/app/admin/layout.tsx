import { Search } from "lucide-react";
import Form from "next/form";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminTabs } from "./admin-ui";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireRole(["admin"]);
  const db = createAdminClient();

  // liczniki "do zrobienia" przy zakładkach
  const head = { count: "exact", head: true } as const;
  const [verifications, disputes, attention, messages, reviews] = await Promise.all([
    db.from("verifications").select("tutor_id", head).eq("status", "submitted"),
    db.from("disputes").select("id", head).eq("status", "open"),
    db.from("payments").select("id", head).eq("needs_attention", true),
    db.from("messages").select("id", head).not("reported_at", "is", null).is("moderated_at", null),
    db.from("reviews").select("id", head).not("reported_at", "is", null).is("moderated_at", null),
  ]);

  return (
    <AppShell user={user}>
      <div className="flex flex-col gap-6">
        <Form action="/admin/szukaj" className="flex gap-2" role="search">
          <Input
            name="q"
            placeholder="Szukaj: L-1042, P-1001, S-1001, pi_…, e-mail"
            aria-label="Szukaj po numerze, identyfikatorze Stripe albo e-mailu"
            className="max-w-md"
          />
          <Button type="submit" variant="outline">
            <Search aria-hidden /> Szukaj
          </Button>
        </Form>
        <AdminTabs
          counts={{
            "/admin/weryfikacja": verifications.count ?? 0,
            "/admin/spory": disputes.count ?? 0,
            "/admin/platnosci": attention.count ?? 0,
            "/admin/moderacja": (messages.count ?? 0) + (reviews.count ?? 0),
          }}
        />
        {children}
      </div>
    </AppShell>
  );
}
