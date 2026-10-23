/**
 * Test dymny M8 na prawdziwym Supabase:
 *  - weryfikacja: plik w prywatnym buckecie (obcy go nie widzi), zgłoszenie, decyzja admina → znaczek + e-mail w kolejce,
 *  - zawieszenie: ban w Auth blokuje logowanie, odwieszenie przywraca,
 *  - ręczna zmiana statusu lekcji z komentarzem → historia + log audytu,
 *  - zaproszenie własnego ucznia → source own,
 *  - statystyki i harmonogram (status pg_cron).
 *
 *   npx tsx scripts/smoke-m8.mts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import type { Database } from "../src/lib/database.types";

config({ path: ".env.local", quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const admin = createClient<Database>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "✓" : "✗"} ${label}${!ok && detail !== undefined ? ` — ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures += 1;
}

const password = `Smoke-${crypto.randomUUID()}`;
async function user(fullName: string, role: string, appRole?: string) {
  const email = `smoke-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@korkuj.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, role },
    app_metadata: appRole ? { role: appRole } : undefined,
  });
  if (error || !data.user) throw error;
  return { id: data.user.id, email };
}
async function signedIn(email: string) {
  const client = createClient<Database>(url, anonKey, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  return { client, error };
}

const tutor = await user("Smoke Weryfikacja", "tutor");
const other = await user("Smoke Inny", "tutor");
const parent = await user("Smoke Rodzic", "parent");
const boss = await user("Smoke Admin", "parent", "admin");

try {
  // app_metadata.role → profiles.role (trigger)
  const { data: bossProfile } = await admin.from("profiles").select("role").eq("id", boss.id).single();
  check("konto admina (rola z app_metadata)", bossProfile?.role === "admin", bossProfile);
  await admin.from("tutors").update({ status: "active", payouts_enabled: true, min_notice_h: 0 }).eq("id", tutor.id);

  // --- weryfikacja: prywatny bucket -----------------------------------------------------
  const asTutor = (await signedIn(tutor.email)).client;
  const path = `${tutor.id}/smoke.pdf`;
  const upload = await asTutor.storage.from("verification-docs").upload(path, new Blob(["%PDF-1.4 smoke"], { type: "application/pdf" }), {
    contentType: "application/pdf",
  });
  check("korepetytor wgrywa dokument do swojego folderu", !upload.error, upload.error?.message);
  const asOther = (await signedIn(other.email)).client;
  const peek = await asOther.storage.from("verification-docs").list(tutor.id);
  check("inny korepetytor nie widzi cudzych dokumentów", (peek.data ?? []).length === 0, peek.data);
  const publicUrl = await fetch(`${url}/storage/v1/object/public/verification-docs/${path}`);
  check(`bucket prywatny: publiczny URL nie działa (HTTP ${publicUrl.status})`, publicUrl.status >= 400);
  const signed = await admin.storage.from("verification-docs").createSignedUrl(path, 60);
  check("admin (serwer) otwiera dokument podpisanym linkiem", !!signed.data?.signedUrl && (await fetch(signed.data.signedUrl)).ok);

  await admin.rpc("submit_verification", { p_tutor_id: tutor.id, p_document_path: path });
  const decision = await admin.rpc("decide_verification", { p_tutor_id: tutor.id, p_admin_id: boss.id, p_decision: "approved" });
  check("decyzja admina zapisana", !decision.error, decision.error);
  const { data: t } = await admin.from("tutors").select("is_verified").eq("id", tutor.id).single();
  check("znaczek „Zweryfikowany” nadany", t?.is_verified === true);
  const { data: vn } = await admin.from("notifications").select("type").eq("user_id", tutor.id).eq("type", "verification_decision");
  check("e-mail o decyzji w kolejce", (vn ?? []).length === 1);

  // --- zawieszenie ---------------------------------------------------------------------------
  await admin.from("profiles").update({ is_suspended: true }).eq("id", parent.id);
  await admin.auth.admin.updateUserById(parent.id, { ban_duration: "876000h" });
  check("zawieszone konto nie zaloguje się", !!(await signedIn(parent.email)).error);
  await admin.from("profiles").update({ is_suspended: false }).eq("id", parent.id);
  await admin.auth.admin.updateUserById(parent.id, { ban_duration: "none" });
  check("po odwieszeniu logowanie działa", !(await signedIn(parent.email)).error);

  // --- link do resetu hasła (jak /auth/confirm) --------------------------------------------------
  const link = await admin.auth.admin.generateLink({ type: "recovery", email: parent.email });
  const anon = createClient<Database>(url, anonKey, { auth: { persistSession: false } });
  const otp = await anon.auth.verifyOtp({ type: "recovery", token_hash: link.data.properties!.hashed_token });
  check("link resetu hasła loguje właściwe konto", otp.data.user?.id === parent.id, otp.error?.message);
  const reuse = await anon.auth.verifyOtp({ type: "recovery", token_hash: link.data.properties!.hashed_token });
  check("link resetu działa tylko raz", !!reuse.error);

  // --- ręczna zmiana statusu ---------------------------------------------------------------------
  const { data: offering } = await admin
    .from("tutor_offerings")
    .insert({ tutor_id: tutor.id, subject_id: 1, levels: ["liceum"], modes: ["online"], price_60: 8000 })
    .select("id")
    .single();
  const { data: child } = await admin.from("students").insert({ parent_id: parent.id, first_name: "Ala", level: "liceum" }).select("id").single();
  const start = new Date(Date.now() + 96 * 3_600_000);
  start.setUTCSeconds(0, 0);
  const { data: hold } = await admin.rpc("create_booking_hold", {
    p_payer_id: parent.id, p_student_id: child!.id, p_offering_id: offering!.id, p_type: "single", p_starts_at: start.toISOString(),
    p_duration_min: 60, p_mode: "online", p_notes: "", p_address: "", p_price: 8000, p_platform_fee: 1200, p_tutor_net: 6800, p_hold_minutes: 35,
  });
  const lessonId = hold![0].lesson_id;
  const noComment = await admin.rpc("admin_set_lesson_status", { p_lesson_id: lessonId, p_to: "cancelled", p_admin_id: boss.id, p_comment: "" });
  check("zmiana statusu bez komentarza odrzucona", !!noComment.error);
  const set = await admin.rpc("admin_set_lesson_status", { p_lesson_id: lessonId, p_to: "cancelled", p_admin_id: boss.id, p_comment: "Test dymny M8" });
  check("ręczna zmiana held → cancelled z komentarzem", !set.error, set.error);
  const { data: audit } = await admin.from("admin_audit_log").select("action, comment").eq("target_id", lessonId);
  check("wpis w logu audytu", audit?.[0]?.action === "lesson_status" && audit[0].comment === "Test dymny M8", audit);

  // --- zaproszenie ----------------------------------------------------------------------------------
  const code = `SMK${Math.random().toString(36).slice(2, 9).replace(/[^a-z0-9]/gi, "")}`.slice(0, 12);
  const inv = await asOther.from("invites").insert({ tutor_id: other.id, code });
  check("korepetytor tworzy zaproszenie (RLS)", !inv.error, inv.error);
  await admin.from("tutors").update({ status: "active" }).eq("id", other.id);
  const accepted = await admin.rpc("accept_invite", { p_code: code, p_payer_id: parent.id, p_student_id: child!.id });
  check(`zaproszenie przyjęte → ${accepted.data?.[0]?.outcome}`, accepted.data?.[0]?.outcome === "own", accepted.error);
  const again = await admin.rpc("accept_invite", { p_code: code, p_payer_id: boss.id, p_student_id: child!.id });
  check("drugie użycie linku odrzucone", !!again.error);

  // --- statystyki i harmonogram --------------------------------------------------------------------
  const stats = await admin.rpc("admin_stats", { p_from: new Date(Date.now() - 30 * 864e5).toISOString(), p_to: new Date(Date.now() + 864e5).toISOString() });
  check("statystyki liczą się", !stats.error && typeof (stats.data as { gmv?: number })?.gmv === "number", stats.error);
  const jobs = await admin.rpc("app_cron_status");
  check(`pg_cron: ${(jobs.data ?? []).length} zadań korki-*`, !jobs.error && (jobs.data ?? []).length >= 5, jobs.error);
} finally {
  await admin.storage.from("verification-docs").remove([`${tutor.id}/smoke.pdf`]);
  const { data: lessons } = await admin.from("lessons").select("id").eq("tutor_id", tutor.id);
  await admin.from("lessons").delete().in("id", (lessons ?? []).map((l) => l.id));
  await admin.from("payments").delete().eq("payer_id", parent.id);
  await admin.from("bookings").delete().eq("tutor_id", tutor.id);
  await admin.from("invites").delete().eq("tutor_id", other.id);
  await admin.from("admin_audit_log").delete().eq("actor_id", boss.id);
  for (const u of [tutor, other, parent, boss]) {
    const { error } = await admin.auth.admin.deleteUser(u.id);
    if (error) console.log(`(sprzątanie ${u.email}: ${error.message})`);
  }
}

console.log(failures ? `\n${failures} błędów` : "\nWszystko działa.");
process.exit(failures ? 1 : 0);
