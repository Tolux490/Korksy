import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { BRAND_NAME } from "@/lib/brand";
import { parseBusy } from "@/lib/calendar-parse";
import type { Json } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const HORIZON_DAYS = 181;

/** Adres prywatny / lokalny — nie pobieramy (ochrona przed odpytywaniem sieci wewnętrznej przez nasz serwer). */
function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v6 = ip.toLowerCase();
    if (v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80")) return true;
    const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateAddress(mapped[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

async function fetchCalendar(url: string): Promise<string> {
  const host = new URL(url).hostname;
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) throw new Error("Adres kalendarza jest niedostępny.");

  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1", "User-Agent": `${BRAND_NAME}-Calendar-Sync/1.0` },
  });
  if (!res.ok) throw new Error(res.status === 404 ? "Kalendarz nie istnieje albo link został zmieniony (404)." : `Serwer kalendarza odpowiedział błędem ${res.status}.`);
  if (new URL(res.url).protocol !== "https:") throw new Error("Kalendarz przekierował na niezabezpieczony adres.");
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) throw new Error("Plik kalendarza jest za duży.");
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("Plik kalendarza jest za duży.");
  if (!text.includes("BEGIN:VCALENDAR")) throw new Error("Pod tym linkiem nie ma kalendarza w formacie iCal.");
  return text;
}

/** Pobiera jeden kalendarz i zapisuje jego zajętości (albo błąd, zostawiając poprzednie). */
export async function syncCalendar(calendar: { id: string; url: string }): Promise<{ ok: boolean; count: number; error?: string }> {
  const db = createAdminClient();
  try {
    const from = new Date(Date.now() - 86_400_000);
    const to = new Date(Date.now() + HORIZON_DAYS * 86_400_000);
    const busy = parseBusy(await fetchCalendar(calendar.url), from, to);
    const { data, error } = await db.rpc("replace_external_busy", { p_calendar_id: calendar.id, p_busy: busy as unknown as Json });
    if (error) throw new Error(error.message);
    return { ok: true, count: data ?? 0 };
  } catch (e) {
    const message = e instanceof Error && e.name !== "TimeoutError" ? e.message : "Kalendarz nie odpowiedział w 10 sekund.";
    await db.rpc("replace_external_busy", { p_calendar_id: calendar.id, p_busy: [], p_error: message });
    return { ok: false, count: 0, error: message };
  }
}

/** Wszystkie podpięte kalendarze (cron co 15 min) albo jednego korepetytora. */
export async function syncCalendars(tutorId?: string): Promise<{ synced: number; failed: number }> {
  let query = createAdminClient().from("tutor_external_calendars").select("id, url").order("last_synced_at", { ascending: true, nullsFirst: true }).limit(200);
  if (tutorId) query = query.eq("tutor_id", tutorId);
  const { data } = await query;
  let synced = 0;
  let failed = 0;
  // kilka naraz, żeby zmieścić się w czasie funkcji
  const list = data ?? [];
  for (let i = 0; i < list.length; i += 5) {
    const results = await Promise.all(list.slice(i, i + 5).map(syncCalendar));
    for (const r of results) {
      if (r.ok) synced++;
      else failed++;
    }
  }
  return { synced, failed };
}
