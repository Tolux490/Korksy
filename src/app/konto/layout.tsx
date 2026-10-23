import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/lib/auth";
import { USER_ROLES } from "@/lib/roles";

export default async function AccountLayout({ children }: LayoutProps<"/konto">) {
  const user = await requireRole(USER_ROLES);
  return <AppShell user={user}>{children}</AppShell>;
}
