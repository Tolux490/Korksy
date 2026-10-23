import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/lib/auth";
import { STUDENT_AREA_ROLES } from "@/lib/roles";

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const user = await requireRole(STUDENT_AREA_ROLES);
  return <AppShell user={user}>{children}</AppShell>;
}
