"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { createRecipientAccount, onboardingLink } from "@/lib/stripe/connect";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * "Podłącz konto do wypłat" (SPEC.md "Onboarding korepetytora do wypłat"):
 * konto Stripe (Accounts v2, panel Express) + link do formularza Stripe (dane, dowód, IBAN).
 */
export async function connectPayouts() {
  const user = await requireRole(["tutor"]);
  const db = createAdminClient();
  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;

  const { data: tutor } = await db.from("tutors").select("stripe_account_id").eq("id", user.id).single();
  let accountId = tutor?.stripe_account_id;
  if (!accountId) {
    accountId = await createRecipientAccount({ tutorId: user.id, email: user.email, name: user.fullName });
    // stripe_account_id nie ma grantu kolumnowego dla korepetytora — zapisuje serwer
    await db.from("tutors").update({ stripe_account_id: accountId }).eq("id", user.id);
  }

  redirect(
    await onboardingLink(accountId, {
      refresh: `${appUrl}/tutor/wyplaty?refresh=1`,
      return: `${appUrl}/tutor/wyplaty?done=1`,
    }),
  );
}

/** "Panel wypłat" — jednorazowy link do Stripe Express Dashboard. */
export async function openPayoutDashboard() {
  const user = await requireRole(["tutor"]);
  const { data: tutor } = await createAdminClient().from("tutors").select("stripe_account_id").eq("id", user.id).single();
  if (!tutor?.stripe_account_id) redirect("/tutor/wyplaty");
  const login = await getStripe().accounts.createLoginLink(tutor.stripe_account_id);
  redirect(login.url);
}
