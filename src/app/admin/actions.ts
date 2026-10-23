"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/app/(auth)/actions";
import { logAdminAction } from "@/lib/admin";
import { requireRole } from "@/lib/auth";
import { chargeUpcomingSeries, expirePackages } from "@/lib/booking/billing-jobs";
import { releasePayouts } from "@/lib/booking/lesson-actions";
import { sendDueNotifications } from "@/lib/notifications/send";

/** Wszystkie zadania płatności naraz (lokalnie nie ma crona; po wdrożeniu robi to pg_cron). */
export async function runJobsNow(): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const series = await chargeUpcomingSeries();
  const packages = await expirePackages();
  const r = await releasePayouts();
  const mail = await sendDueNotifications();
  await logAdminAction({ actorId: admin.id, action: "jobs_run", targetType: "system", details: { paid: r.paid, charged: series.charged, emails: mail.sent } });
  revalidatePath("/admin", "layout");
  return {
    message: [
      `Wypłacono: ${r.paid}, czeka na konto Stripe korepetytora: ${r.waiting}${r.failed ? `, błędy: ${r.failed}` : ""}.`,
      `Obciążenia serii: ${series.charged} udanych, ${series.failed} nieudanych.`,
      `Wygasłe pakiety: ${packages.expired} (zwrócono ${(packages.refunded / 100).toFixed(2)} zł).`,
      `E-maile: ${mail.sent} wysłanych${mail.failed ? `, ${mail.failed} błędów` : ""}${process.env.RESEND_API_KEY ? "" : " (tylko log, brak RESEND_API_KEY)"}.`,
    ].join(" "),
  };
}
