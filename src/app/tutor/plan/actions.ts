"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { billingPortalUrl, createProCheckout } from "@/lib/stripe/subscriptions";

export async function subscribePro() {
  const user = await requireRole(["tutor"]);
  redirect(await createProCheckout(user.id, user.email));
}

export async function manageSubscription() {
  const user = await requireRole(["tutor"]);
  redirect(await billingPortalUrl(user.id, user.email));
}
