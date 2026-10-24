import { AccountMenu } from "@/components/account-menu";
import { AppNav } from "@/components/app-nav";
import { Logo } from "@/components/logo";
import { NotificationBell } from "@/components/notification-bell";
import type { CurrentUser } from "@/lib/auth";
import { homePathFor, ROLE_LABELS } from "@/lib/roles";

/**
 * Układ zalogowanej części aplikacji: nagłówek + dolna nawigacja na telefonie
 * (SPEC.md: mobile-first, 390 px), nawigacja w nagłówku od szerokości md.
 */
export function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-background/95 sticky top-0 z-10 border-b backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-4 px-4">
          <Logo href={homePathFor(user.role)} />
          <AppNav role={user.role} variant="top" />
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell user={user} />
            <AccountMenu name={user.fullName} email={user.email} role={user.role} roleLabel={ROLE_LABELS[user.role]} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-24 md:pb-10">{children}</main>

      <AppNav role={user.role} variant="bottom" />
    </div>
  );
}
