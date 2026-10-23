/**
 * Sprawdzenie na prawdziwej bazie (Supabase) i lokalnym serwerze: kalendarz rodzica (iCal),
 * limity prób, załączniki w czacie (wgranie, zapis, podpisany link, sprzątanie),
 * przeszkody do usunięcia konta, nowe zadania cron.
 *
 *   npx tsx scripts/smoke-privacy.mts [http://localhost:3000]
 *
 * Wiadomość testowa i plik są usuwane na końcu.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import type { Database } from "../src/lib/database.types";

config({ path: ".env.local", quiet: true });
const app = process.argv[2] ?? "http://localhost:3000";
const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
};

// 1. Kalendarz rodzica: lekcje wszystkich dzieci w jednym pliku
const { data: lesson } = await db
  .from("lessons")
  .select("student:students(parent_id)")
  .in("status", ["confirmed", "scheduled", "cancelled"])
  .gte("starts_at", new Date(Date.now() - 29 * 86_400_000).toISOString())
  .limit(1)
  .maybeSingle();
const parentId = lesson?.student?.parent_id;
if (parentId) {
  const { data: profile } = await db.from("profiles").select("ical_token").eq("id", parentId).single();
  const res = await fetch(`${app}/api/ical/${profile!.ical_token}.ics`);
  const ics = await res.text();
  const events = ics.split("BEGIN:VEVENT").length - 1;
  check("kalendarz rodzica", res.ok && ics.startsWith("BEGIN:VCALENDAR") && events > 0, `${events} lekcji`);
} else {
  check("kalendarz rodzica", false, "brak lekcji z ostatnich 30 dni w bazie");
}
const fake = await fetch(`${app}/api/ical/00000000-0000-4000-8000-000000000000.ics`);
check("nieznany token kalendarza = 404", fake.status === 404);

// 2. Limity prób
const key = `smoke:${Date.now()}`;
const hits: boolean[] = [];
for (let i = 0; i < 3; i++) {
  const { data } = await db.rpc("hit_rate_limit", { p_key: key, p_limit: 2, p_window_seconds: 3600 });
  hits.push(Boolean(data));
}
check("limit prób", JSON.stringify(hits) === "[true,true,false]", JSON.stringify(hits));

// 3. Załączniki: rozmowa z odblokowanym kontaktem
const { data: conv } = await db.from("conversations").select("id, parent_id").eq("contact_unlocked", true).limit(1).maybeSingle();
if (conv) {
  const { data: ticket, error: ticketError } = await db.storage.from("chat-attachments").createSignedUploadUrl(`${conv.id}/${crypto.randomUUID()}.txt`);
  check("podpisany link do wgrania", !!ticket && !ticketError, ticketError?.message);
  if (ticket) {
    const body = new Blob(["Zadanie domowe: str. 42"], { type: "text/plain" });
    const { error: uploadError } = await db.storage.from("chat-attachments").uploadToSignedUrl(ticket.path, ticket.token, body, { contentType: "text/plain" });
    check("wgranie pliku", !uploadError, uploadError?.message);
    const { data: messageId, error: postError } = await db.rpc("post_message", {
      p_conversation_id: conv.id,
      p_sender_id: conv.parent_id,
      p_body: "Test załącznika (smoke)",
      p_masked: false,
      p_attachments: [{ path: ticket.path, name: "zadanie.txt", size: body.size, type: "text/plain" }],
    });
    check("wiadomość z załącznikiem", !!messageId && !postError, postError?.message);
    const { data: signed } = await db.storage.from("chat-attachments").createSignedUrl(ticket.path, 60, { download: "zadanie.txt" });
    const download = signed ? await fetch(signed.signedUrl) : null;
    check("pobranie przez podpisany link", download?.ok === true && (await download.text()).includes("str. 42"));
    const { error: badPath } = await db.rpc("post_message", {
      p_conversation_id: conv.id,
      p_sender_id: conv.parent_id,
      p_body: "x",
      p_masked: false,
      p_attachments: [{ path: "inna-rozmowa/plik.pdf", name: "plik.pdf", size: 1, type: "application/pdf" }],
    });
    check("cudza ścieżka odrzucona", !!badPath?.message.includes("invalid_attachments"));
    const anonDownload = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/chat-attachments/${ticket.path}`);
    check("bucket niepubliczny", !anonDownload.ok, `HTTP ${anonDownload.status}`);
    const appDownload = await fetch(`${app}/api/zalaczniki/${messageId}/0`, { redirect: "manual" });
    check("pobranie bez logowania = 404", appDownload.status === 404, `HTTP ${appDownload.status}`);

    // sprzątanie
    if (messageId) await db.from("messages").delete().eq("id", messageId);
    await db.storage.from("chat-attachments").remove([ticket.path]);
  }
} else {
  check("załączniki", false, "brak rozmowy z odblokowanym kontaktem");
}

// 4. Usunięcie konta: przeszkody liczą się bez błędów
if (parentId) {
  const { data: blockers, error } = await db.rpc("account_deletion_blockers", { p_user_id: parentId });
  check("przeszkody do usunięcia konta", !error && Array.isArray(blockers), JSON.stringify(blockers));
}

// 5. Cron: nowe endpointy
const auth = { Authorization: `Bearer ${process.env.CRON_SECRET}` };
const cleanup = await fetch(`${app}/api/cron/daily-cleanup`, { method: "POST", headers: auth });
check("cron daily-cleanup", cleanup.ok, JSON.stringify(await cleanup.json()));
const sync = await fetch(`${app}/api/cron/sync-calendars`, { method: "POST", headers: auth });
check("cron sync-calendars", sync.ok, JSON.stringify(await sync.json()));
const unauthorized = await fetch(`${app}/api/cron/daily-cleanup`, { method: "POST" });
check("cron bez sekretu = 401", unauthorized.status === 401);

console.log(failures ? `\n${failures} błędów` : "\nWszystko działa.");
process.exit(failures ? 1 : 0);
