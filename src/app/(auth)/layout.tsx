import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/roles";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user.role));

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-8 px-4 py-8">
      <Logo />
      <main className="flex flex-1 flex-col gap-6">{children}</main>
      <p className="text-muted-foreground flex gap-4 text-xs">
        <Link href="/regulamin" className="hover:underline">
          Regulamin
        </Link>
        <Link href="/polityka-prywatnosci" className="hover:underline">
          Polityka prywatności
        </Link>
      </p>
    </div>
  );
}
