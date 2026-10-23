import type { NextRequest } from "next/server";
import { apiAuth, apiError, apiJson } from "@/lib/api";
import { formatPLN } from "@/lib/money/split";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { cashOut, cashoutAvailable } from "@/lib/wallet";

/** POST /api/v1/payments/cashout — wypłata dostępnego salda na kartę / konto (zwrot w Stripe), jak na stronie. */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  if (!(await allow("booking", auth.user.id))) return apiError(429, "rate_limited", TOO_MANY);
  const available = await cashoutAvailable(auth.user.id);
  if (available <= 0) return apiError(422, "rejected", "Nie ma salda, które można teraz wypłacić.");
  try {
    const { paid } = await cashOut(auth.user.id, available);
    return apiJson({ message: `Zlecone. ${formatPLN(paid)} wróci na Twoją kartę albo konto w ciągu kilku dni roboczych.` });
  } catch (e) {
    console.error("Wypłata salda:", e);
    return apiError(422, "rejected", "Nie udało się zlecić wypłaty. Spróbuj za chwilę albo napisz do nas.");
  }
}
