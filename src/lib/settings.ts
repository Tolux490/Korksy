import "server-only";
import { cache } from "react";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

const feeRule = z.object({ rate_bps: z.number().int().min(0), fixed_grosze: z.number().int().min(0) });

/** Wartości biznesowe z tabeli settings (SPEC: nie hardkodujemy prowizji ani okien czasowych). */
const settingsSchema = z.object({
  fees: z.object({ free_marketplace: feeRule, free_own: feeRule, pro_marketplace: feeRule, pro_own: feeRule }),
  hold_minutes: z.number().int().min(31),
  checkout_session_minutes: z.number().int().min(30),
  async_payment_hold_h: z.number().int().min(1),
  default_cancellation_window_h: z.number().int(),
  package_validity_days: z.number().int().min(1),
  series_charge_before_h: z.number().int().min(25),
  intro_offer: z.object({ days: z.number().int().min(0), until: z.string().nullable() }).default({ days: 0, until: null }),
  stripe_fee_estimate: feeRule.default({ rate_bps: 150, fixed_grosze: 100 }),
  /** false = tryb testowy: tylko pojedyncze lekcje, płatność bezpośrednio u korepetytora, bez Stripe i prowizji. */
  online_payments: z.boolean().default(true),
});

export type AppSettings = z.infer<typeof settingsSchema>;

export const getSettings = cache(async (): Promise<AppSettings> => {
  const { data, error } = await createAdminClient().from("settings").select("key, value");
  if (error) throw new Error(`settings: ${error.message}`);
  return settingsSchema.parse(Object.fromEntries((data ?? []).map((row) => [row.key, row.value])));
});
