import Link from "next/link";
import { Logo } from "@/components/logo";
import { requireRole } from "@/lib/auth";

export default async function OnboardingLayout({ children }: LayoutProps<"/onboarding/tutor">) {
  await requireRole(["tutor"]);
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between">
        <Logo href="/tutor" />
        <Link href="/tutor" className="text-muted-foreground text-sm hover:underline">
          Zapisz i wróć później
        </Link>
      </header>
      {children}
    </div>
  );
}
