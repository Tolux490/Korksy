import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/lib/auth";

export default async function TutorLayout({ children }: LayoutProps<"/tutor">) {
  const user = await requireRole(["tutor"]);
  return <AppShell user={user}>{children}</AppShell>;
}
