import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Pagination } from "@/components/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { emailsById } from "@/lib/admin";
import { requireRole } from "@/lib/auth";
import { ROLE_LABELS, USER_ROLES, type UserRole } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Admin: użytkownicy" };

const PAGE_SIZE = 40;

/** Użytkownicy: wyszukiwanie po imieniu/nazwisku lub e-mailu, filtr roli (SPEC.md "panel admina" pkt 1). */
export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/uzytkownicy">) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const role = USER_ROLES.find((r) => r === params.rola);
  const suspendedOnly = params.zawieszeni === "1";
  const page = Math.max(1, Number(params.strona) || 1);

  const emails = await emailsById();
  const db = createAdminClient();
  let query = db
    .from("profiles")
    .select("id, full_name, role, is_suspended, created_at, tutor:tutors(status, slug)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (role) query = query.eq("role", role);
  if (suspendedOnly) query = query.eq("is_suspended", true);
  if (q) {
    // znaki specjalne składni PostgREST (przecinki, nawiasy) usuwamy z frazy
    const safe = q.replace(/[,()*\\%]/g, " ").trim();
    const byEmail = [...emails].filter(([, u]) => u.email.toLowerCase().includes(q.toLowerCase())).map(([id]) => id);
    const conditions = [`full_name.ilike.*${safe}*`];
    if (byEmail.length) conditions.push(`id.in.(${byEmail.slice(0, 200).join(",")})`);
    query = query.or(conditions.join(","));
  }
  const { data: users, count } = await query;
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  const hrefFor = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (role) sp.set("rola", role);
    if (suspendedOnly) sp.set("zawieszeni", "1");
    if (p > 1) sp.set("strona", String(p));
    return `/admin/uzytkownicy${sp.size ? `?${sp}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Użytkownicy</h1>

      <Form action="/admin/uzytkownicy" className="flex flex-wrap items-end gap-2">
        <Input name="q" defaultValue={q} placeholder="Imię, nazwisko lub e-mail" aria-label="Szukaj" className="w-full sm:w-64" />
        <NativeSelect name="rola" defaultValue={role ?? ""} aria-label="Rola" className="w-40">
          <option value="">Wszystkie role</option>
          {USER_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </NativeSelect>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="zawieszeni" value="1" defaultChecked={suspendedOnly} /> tylko zawieszeni
        </label>
        <Button type="submit" variant="outline">
          Szukaj
        </Button>
      </Form>

      <p className="text-muted-foreground text-sm">Wyników: {count ?? 0}</p>
      <ul className="divide-y rounded-xl border">
        {(users ?? []).map((u) => {
          const auth = emails.get(u.id);
          return (
            <li key={u.id}>
              <Link href={`/admin/uzytkownicy/${u.id}`} className="hover:bg-muted/50 flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
                <span className="flex-1 truncate">
                  <span className="font-medium">{u.full_name || "brak"}</span>
                  <span className="text-muted-foreground text-sm"> · {auth?.email ?? "brak e-maila"}</span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge variant="secondary">{ROLE_LABELS[u.role as UserRole]}</Badge>
                  {u.tutor && <Badge variant="outline">profil: {u.tutor.status}</Badge>}
                  {u.is_suspended && <Badge variant="destructive">zawieszone</Badge>}
                  <span className="text-muted-foreground">od {formatDate(u.created_at)}</span>
                </span>
              </Link>
            </li>
          );
        })}
        {(users ?? []).length === 0 && <li className="text-muted-foreground px-3 py-6 text-center text-sm">Nic nie znaleziono.</li>}
      </ul>
      <Pagination page={page} pageCount={pageCount} hrefFor={hrefFor} />
    </div>
  );
}
