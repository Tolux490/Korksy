import { CalendarDays, MessageCircle, Star } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/roles";

const POINTS = [
  { icon: CalendarDays, text: "Wolne terminy korepetytorów w jednym kalendarzu" },
  { icon: MessageCircle, text: "Czat z korepetytorem przed pierwszą lekcją" },
  { icon: Star, text: "Opinie tylko od osób po lekcji" },
];

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user.role));

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,34rem)]">
      <div className="flex flex-col px-4 py-6 sm:px-8">
        <Logo />
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 py-10">{children}</main>
        <p className="text-muted-foreground flex gap-4 text-xs">
          <Link href="/regulamin" className="hover:text-ink">
            Regulamin
          </Link>
          <Link href="/polityka-prywatnosci" className="hover:text-ink">
            Polityka prywatności
          </Link>
        </p>
      </div>
      <aside className="relative m-3 hidden overflow-hidden rounded-[2rem] bg-[oklch(0.3_0.06_165)] p-12 text-white lg:flex lg:flex-col lg:justify-end">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -right-32 size-[28rem] rounded-full bg-[radial-gradient(closest-side,oklch(0.6_0.13_160/0.45),transparent)]"
        />
        <div className="relative flex flex-col gap-8">
          <p className="font-heading text-4xl leading-[1.1] font-medium tracking-[-0.025em] text-balance">
            Dobry korepetytor, termin, który pasuje, i zero dzwonienia.
          </p>
          <ul className="flex flex-col gap-3 text-sm">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3 rounded-2xl bg-white/[0.07] px-4 py-3 ring-1 ring-white/10">
                <p.icon className="text-highlight size-4 shrink-0" aria-hidden />
                <span className="text-white/85">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
