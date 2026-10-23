"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { formatPLN } from "@/lib/money/split";
import { PAYER_ROLES } from "@/lib/roles";
import { cashOut, cashoutAvailable } from "@/lib/wallet";

/** Wypłata całego dostępnego salda na kartę / konto (zwrot w Stripe z płatności za odwołane lekcje). */
export async function cashOutWallet(): Promise<FormState> {
  const user = await requireRole(PAYER_ROLES);
  const available = await cashoutAvailable(user.id);
  if (available <= 0) return { error: "Nie ma salda, które można teraz wypłacić." };
  try {
    const { paid } = await cashOut(user.id, available);
    revalidatePath("/panel/platnosci");
    return { message: `Zlecone. ${formatPLN(paid)} wróci na Twoją kartę albo konto w ciągu kilku dni roboczych.` };
  } catch (e) {
    console.error("Wypłata salda:", e);
    revalidatePath("/panel/platnosci");
    return { error: "Nie udało się zlecić wypłaty. Spróbuj za chwilę albo napisz do nas." };
  }
}
