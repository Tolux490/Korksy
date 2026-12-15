import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { PAYER_ROLES } from "@/lib/roles";
import { abandonCheckout } from "@/lib/booking/abandon";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Rezerwacja anulowana", robots: { index: false } };

/**
 * Rodzic wrócił ze Stripe bez płacenia. Zwalniamy termin od razu (zamiast czekać
 * 35 min na wygaśnięcie blokady) i zamykamy sesję, żeby nie dało się już zapłacić.
 */
export default async function BookingCancelledPage({ searchParams }: PageProps<"/rezerwacja/anulowano">) {
  const user = await requireRole(PAYER_ROLES);
  const bookingId = z.uuid().safeParse((await searchParams).rezerwacja);
  if (!bookingId.success) notFound();

  const supabase = await createClient();
  const { data: booking } = await supabase
    .from("bookings")
    .select("id, status, tutor:tutors(slug), payments(stripe_checkout_session_id)")
    .eq("id", bookingId.data)
    .eq("payer_id", user.id)
    .maybeSingle();
  if (!booking) notFound();

  const sessionId = booking.payments[0]?.stripe_checkout_session_id;
  if ((await abandonCheckout(booking.id, user.id)) === "paid") redirect(`/rezerwacja/sukces?session_id=${sessionId}`);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-6">
      <Logo />
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Rezerwacja anulowana</h1>
      <p className="text-muted-foreground text-sm">Nie pobraliśmy żadnych pieniędzy, a termin jest znowu wolny.</p>
      <Link href={`/korepetytor/${booking.tutor?.slug}#terminy`} className={buttonVariants({ className: "self-start" })}>
        Wybierz termin ponownie
      </Link>
    </div>
  );
}
