import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

/** Endpointy /api/cron/* wołane przez pg_cron (pg_net) z nagłówkiem Authorization: Bearer CRON_SECRET. */
export function authorizedCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  // porównanie w stałym czasie
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
