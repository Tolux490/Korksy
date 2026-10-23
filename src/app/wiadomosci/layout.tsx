import { AppShell } from "@/components/app-shell";
import { requireRole } from "@/lib/auth";

/** Czat prowadzi płacący (rodzic, uczeń 18+) i korepetytor — nie konto dziecka (SPEC.md "Małoletni", pkt 3). */
export default async function MessagesLayout({ children }: LayoutProps<"/wiadomosci">) {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  return <AppShell user={user}>{children}</AppShell>;
}
