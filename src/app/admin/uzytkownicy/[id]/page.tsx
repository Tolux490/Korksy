import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { AUDIT_ACTION_LABELS } from "@/lib/admin";
import { requireRole } from "@/lib/auth";
import { lessonStatus } from "@/lib/lesson-status";
import { levelLabel } from "@/lib/levels";
import { formatPLN } from "@/lib/money/split";
import { ROLE_LABELS, type UserRole } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate, formatLessonTime } from "@/lib/time";
import { ResetLinkForm, RestoreAccountForm, RoleForm, SuspendForm } from "./user-forms";
import { walletBalance } from "@/lib/wallet";

export const metadata: Metadata = { title: "Admin: konto" };

const VERIFICATION_LABELS: Record<string, string> = {
  none: "nie zgłoszono",
  submitted: "czeka na decyzję",
  approved: "zweryfikowany",
  rejected: "odrzucony",
  needs_changes: "poproszono o poprawkę",
};

export default async function AdminUserPage({ params }: PageProps<"/admin/uzytkownicy/[id]">) {
  const admin = await requireRole(["admin"]);
  const { id } = await params;
  const db = createAdminClient();

  const { data: profile } = await db
    .from("profiles")
    .select("id, full_name, role, phone, city, is_suspended, marketing_consent, created_at, stripe_customer_id, deletion_requested_at, deleted_at")
    .eq("id", id)
    .maybeSingle();
  if (!profile) notFound();

  const [{ data: authData }, { data: tutor }, { data: verification }, { data: children }, { data: log }] = await Promise.all([
    db.auth.admin.getUserById(id),
    db
      .from("tutors")
      .select("slug, status, plan, stripe_account_id, payouts_enabled, is_verified, is_super, rating_avg, rating_count, cancellation_count")
      .eq("id", id)
      .maybeSingle(),
    db.from("verifications").select("status, review_note, submitted_at").eq("tutor_id", id).maybeSingle(),
    db.from("students").select("id, first_name, level, user_id").eq("parent_id", id),
    db
      .from("admin_audit_log")
      .select("id, action, comment, created_at, actor:profiles(full_name)")
      .eq("target_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const studentIds = (children ?? []).map((c) => c.id);
  const lessonQuery = db
    .from("lessons")
    .select("id, starts_at, status, price, tutor:tutors(display_name), student:students(first_name)")
    .order("starts_at", { ascending: false })
    .limit(20);
  const { data: lessons } = tutor
    ? await lessonQuery.eq("tutor_id", id)
    : studentIds.length
      ? await lessonQuery.in("student_id", studentIds)
      : { data: [] };

  const authUser = authData.user;
  const balance = await walletBalance(id);
  const isSelf = admin.id === id;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/uzytkownicy" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Użytkownicy
      </Link>

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">{profile.full_name || "brak"}</h1>
          <Badge variant="secondary">{ROLE_LABELS[profile.role as UserRole]}</Badge>
          {profile.is_suspended && <Badge variant="destructive">zawieszone</Badge>}
          {profile.deleted_at ? (
            <Badge variant="outline">zanonimizowane {formatDate(profile.deleted_at)}</Badge>
          ) : (
            profile.deletion_requested_at && <Badge variant="destructive">usunięte przez użytkownika {formatDate(profile.deletion_requested_at)}</Badge>
          )}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">E-mail</dt>
          <dd className="[overflow-wrap:anywhere]">{authUser?.email ?? "brak"}</dd>
          <dt className="text-muted-foreground">Telefon</dt>
          <dd>{profile.phone || "brak"}</dd>
          <dt className="text-muted-foreground">Konto od</dt>
          <dd>{formatDate(profile.created_at)}</dd>
          <dt className="text-muted-foreground">Ostatnie logowanie</dt>
          <dd>{authUser?.last_sign_in_at ? formatLessonTime(authUser.last_sign_in_at) : "brak"}</dd>
          <dt className="text-muted-foreground">Saldo w aplikacji</dt>
          <dd>{formatPLN(balance)}</dd>
          <dt className="text-muted-foreground">Zgoda marketingowa</dt>
          <dd>{profile.marketing_consent ? "tak" : "nie"}</dd>
        </dl>
      </section>

      {tutor && (
        <section className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
          <h2 className="font-medium">Profil korepetytora</h2>
          <p>
            Status: <span className="font-medium">{tutor.status}</span> · plan {tutor.plan} ·{" "}
            <Link href={`/korepetytor/${tutor.slug}`} className="underline underline-offset-4">
              profil publiczny
            </Link>
          </p>
          <p>
            Weryfikacja: {VERIFICATION_LABELS[verification?.status ?? "none"]}
            {verification?.review_note && <span className="text-muted-foreground">: {verification.review_note}</span>}
            {tutor.is_super && " · Superkorepetytor"}
          </p>
          <p>
            Stripe: {tutor.stripe_account_id ? (tutor.payouts_enabled ? "wypłaty aktywne" : "konto niedokończone") : "niepodłączony"} ·
            ocena {tutor.rating_avg ?? "brak"} ({tutor.rating_count}) · odwołania: {tutor.cancellation_count}
          </p>
        </section>
      )}

      {(children ?? []).length > 0 && (
        <section className="flex flex-col gap-2 text-sm">
          <h2 className="font-medium">Uczniowie na koncie</h2>
          <ul className="flex flex-wrap gap-2">
            {(children ?? []).map((c) => (
              <li key={c.id} className="rounded-md border px-2 py-1">
                {c.first_name} · {levelLabel(c.level)}
                {c.user_id && c.user_id !== id && " · ma konto podglądu"}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Ostatnie lekcje</h2>
        {(lessons ?? []).length === 0 ? (
          <p className="text-muted-foreground text-sm">Brak.</p>
        ) : (
          <ul className="divide-y rounded-xl border text-sm">
            {(lessons ?? []).map((l) => {
              const s = lessonStatus(l.status);
              return (
                <li key={l.id}>
                  <Link href={`/admin/lekcje/${l.id}`} className="hover:bg-muted/50 flex flex-wrap items-center gap-2 px-3 py-2">
                    <span className="first-letter:uppercase">{formatLessonTime(l.starts_at)}</span>
                    <span className="text-muted-foreground">
                      {tutor ? l.student?.first_name : l.tutor?.display_name} · {formatPLN(l.price)}
                    </span>
                    <Badge variant={s.tone} className="ml-auto">
                      {s.label}
                    </Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {profile.deletion_requested_at && !profile.deleted_at && (
        <section className="flex max-w-xl flex-col gap-2 rounded-xl border p-4">
          <h2 className="font-medium">Prośba o usunięcie konta</h2>
          <p className="text-muted-foreground text-sm">
            Użytkownik usunął konto {formatDate(profile.deletion_requested_at)}. Dane zostaną zanonimizowane po okresie karencji (ustawienie
            account_deletion_grace_days). Do tego czasu możesz konto przywrócić.
          </p>
          <RestoreAccountForm userId={id} />
        </section>
      )}

      {!isSelf && (
        <section className="grid gap-4 md:grid-cols-3">
          <div className="flex flex-col gap-2 rounded-xl border p-4">
            <h2 className="font-medium">{profile.is_suspended ? "Odwieszenie" : "Zawieszenie"}</h2>
            <SuspendForm userId={id} suspended={profile.is_suspended} />
          </div>
          <div className="flex flex-col gap-2 rounded-xl border p-4">
            <h2 className="font-medium">Rola</h2>
            {profile.role === "student_minor" ? (
              <p className="text-muted-foreground text-sm">Konto dziecka. Rolą zarządza rodzic.</p>
            ) : (
              <RoleForm userId={id} role={profile.role} />
            )}
          </div>
          <div className="flex flex-col gap-2 rounded-xl border p-4">
            <h2 className="font-medium">Hasło</h2>
            <p className="text-muted-foreground text-xs">Jednorazowy link do ustawienia nowego hasła. Przekaż go użytkownikowi.</p>
            <ResetLinkForm userId={id} />
          </div>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Historia działań adminów</h2>
        {(log ?? []).length === 0 ? (
          <p className="text-muted-foreground text-sm">Brak.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {(log ?? []).map((l) => (
              <li key={l.id}>
                <span className="font-medium">{AUDIT_ACTION_LABELS[l.action] ?? l.action}</span>
                {l.comment && <span className="[overflow-wrap:anywhere]">: {l.comment}</span>}
                <span className="text-muted-foreground">
                  {" "}
                  · {l.actor?.full_name ?? "system"}, {formatLessonTime(l.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
