import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/lib/auth";

/** Stałe terminy widzi korepetytor i płacący (rodzic, uczeń 18+). */
export default async function StandingLayout({ children }: LayoutProps<"/stale-terminy">) {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  return <AppShell user={user}>{children}</AppShell>;
}
