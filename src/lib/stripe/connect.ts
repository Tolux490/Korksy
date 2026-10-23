import "server-only";
import { getStripe } from "@/lib/stripe/server";

/**
 * Konta korepetytorów w Stripe Connect — Accounts v2 (Stripe nie przyjmuje już
 * nowych integracji na Accounts v1). Korepetytor ma konfigurację "recipient":
 * tylko przyjmuje przelewy od platformy (model "separate charges and transfers"
 * z SPEC.md), a panel Express służy mu do podglądu wypłat.
 */

const INCLUDE = ["configuration.recipient", "requirements"] as const;

export interface PayoutStatus {
  accountId: string;
  /** Można robić przelewy na konto i dalej wypłaty na rachunek bankowy. */
  payoutsEnabled: boolean;
  /** Stripe nie czeka już na żadne dane od korepetytora. */
  detailsSubmitted: boolean;
  /** Opisy brakujących informacji (do pokazania korepetytorowi). */
  currentlyDue: string[];
}

export async function createRecipientAccount(a: { tutorId: string; email: string | null; name: string }): Promise<string> {
  // Stripe wymaga e-maila kontaktowego dla konfiguracji recipient
  if (!a.email) throw new Error("Konto korepetytora nie ma adresu e-mail, więc nie można podłączyć wypłat.");
  const account = await getStripe().v2.core.accounts.create(
    {
      contact_email: a.email,
      display_name: a.name || undefined,
      dashboard: "express",
      identity: { country: "pl", entity_type: "individual" },
      configuration: {
        recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
      },
      defaults: {
        currency: "pln",
        locales: ["pl-PL"],
        profile: { product_description: "Korepetycje" },
        responsibilities: { fees_collector: "application_express", losses_collector: "application" },
      },
      metadata: { tutor_id: a.tutorId },
      include: [...INCLUDE],
    },
    { idempotencyKey: `account_v2_${a.tutorId}` },
  );
  return account.id;
}

export async function onboardingLink(accountId: string, urls: { refresh: string; return: string }): Promise<string> {
  const link = await getStripe().v2.core.accountLinks.create({
    account: accountId,
    use_case: {
      type: "account_onboarding",
      account_onboarding: { configurations: ["recipient"], refresh_url: urls.refresh, return_url: urls.return },
    },
  });
  return link.url;
}

export async function fetchPayoutStatus(accountId: string): Promise<PayoutStatus> {
  const account = await getStripe().v2.core.accounts.retrieve(accountId, { include: [...INCLUDE] });
  const balance = account.configuration?.recipient?.capabilities?.stripe_balance;
  const transfers = balance?.stripe_transfers?.status;
  const payouts = balance?.payouts?.status;
  const due = (account.requirements?.entries ?? []).filter((e) =>
    ["currently_due", "past_due"].includes(e.minimum_deadline?.status ?? ""),
  );
  return {
    accountId,
    payoutsEnabled: transfers === "active" && (payouts === undefined || payouts === "active"),
    detailsSubmitted: due.length === 0,
    currentlyDue: due.map((e) => e.description ?? "").filter(Boolean),
  };
}
