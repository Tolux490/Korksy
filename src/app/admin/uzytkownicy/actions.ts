"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { cancelAccountDeletion } from "@/lib/account-deletion";
import { logAdminAction } from "@/lib/admin";
import { requireRole } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

const idSchema = z.uuid();
const reasonSchema = z.string().trim().min(5, { error: "Podaj powód (min. 5 znaków). Zapiszemy go w logu audytu." }).max(1000);

function refresh(userId: string) {
  revalidatePath(`/admin/uzytkownicy/${userId}`);
  revalidatePath("/admin/uzytkownicy");
}

/** Zawieszenie: flaga w profilu (aplikacja → /konto-zawieszone), blokada logowania w Auth, profil korepetytora znika z wyszukiwarki. */
export async function suspendUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const userId = idSchema.parse(formData.get("userId"));
  const reason = reasonSchema.safeParse(formData.get("reason"));
  if (!reason.success) return { error: reason.error.issues[0].message };
  if (userId === admin.id) return { error: "Nie możesz zawiesić własnego konta." };

  const db = createAdminClient();
  const { error } = await db.from("profiles").update({ is_suspended: true }).eq("id", userId);
  if (error) return { error: "Nie udało się zawiesić konta." };
  await db.from("tutors").update({ status: "suspended" }).eq("id", userId);
  await db.auth.admin.updateUserById(userId, { ban_duration: "876000h" });
  await logAdminAction({ actorId: admin.id, action: "user_suspended", targetType: "user", targetId: userId, comment: reason.data });
  refresh(userId);
  return { message: "Konto zawieszone. Przyszłych lekcji nie odwołujemy automatycznie. Sprawdź je w zakładce Lekcje." };
}

export async function unsuspendUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const userId = idSchema.parse(formData.get("userId"));
  const reason = reasonSchema.safeParse(formData.get("reason"));
  if (!reason.success) return { error: reason.error.issues[0].message };

  const db = createAdminClient();
  await db.from("profiles").update({ is_suspended: false }).eq("id", userId);
  // korepetytor wraca jako aktywny tylko, jeśli kiedyś przeszedł kreator (akceptacja regulaminu)
  const { data: tutor } = await db.from("tutors").select("terms_accepted_at").eq("id", userId).maybeSingle();
  if (tutor) await db.from("tutors").update({ status: tutor.terms_accepted_at ? "active" : "draft" }).eq("id", userId);
  await db.auth.admin.updateUserById(userId, { ban_duration: "none" });
  await logAdminAction({ actorId: admin.id, action: "user_unsuspended", targetType: "user", targetId: userId, comment: reason.data });
  refresh(userId);
  return { message: "Konto odwieszone." };
}

const roleSchema = z.enum(["parent", "adult_student", "tutor", "admin"], { error: "Wybierz rolę." });

/** Rola żyje w app_metadata (tylko serwer); trigger sync_role_from_app_metadata przepisuje ją do profiles. */
export async function changeRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const userId = idSchema.parse(formData.get("userId"));
  const role = roleSchema.safeParse(formData.get("role"));
  if (!role.success) return { error: role.error.issues[0].message };
  const reason = reasonSchema.safeParse(formData.get("reason"));
  if (!reason.success) return { error: reason.error.issues[0].message };
  if (userId === admin.id) return { error: "Nie zmieniaj roli własnego konta." };

  const db = createAdminClient();
  const { data: before } = await db.from("profiles").select("role").eq("id", userId).single();
  if (before?.role === role.data) return { error: "Konto ma już tę rolę." };
  if (before?.role === "student_minor") return { error: "Kontem dziecka zarządza rodzic, więc nie zmieniamy mu roli." };

  const { data: authUser } = await db.auth.admin.getUserById(userId);
  const { error } = await db.auth.admin.updateUserById(userId, {
    app_metadata: { ...(authUser.user?.app_metadata ?? {}), role: role.data },
  });
  if (error) return { error: "Nie udało się zmienić roli." };
  // były korepetytor znika z wyszukiwarki (profil zostaje — historia lekcji)
  if (before?.role === "tutor") await db.from("tutors").update({ status: "draft" }).eq("id", userId);

  await logAdminAction({
    actorId: admin.id,
    action: "role_changed",
    targetType: "user",
    targetId: userId,
    comment: reason.data,
    details: { from: before?.role, to: role.data },
  });
  refresh(userId);
  return { message: "Rola zmieniona. Użytkownik zobaczy nowy panel po ponownym zalogowaniu." };
}

export type ResetState = FormState & { link?: string };

/**
 * Jednorazowy link do ustawienia nowego hasła (ważny ok. 1 h). Admin przekazuje go użytkownikowi;
 * nie wysyłamy go sami, bo konta testowe mają fikcyjne adresy. Każde wygenerowanie trafia do logu.
 */
export async function passwordResetLink(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const admin = await requireRole(["admin"]);
  const userId = idSchema.parse(formData.get("userId"));
  const db = createAdminClient();
  const { data: authUser } = await db.auth.admin.getUserById(userId);
  const email = authUser.user?.email;
  if (!email) return { error: "Konto nie ma adresu e-mail." };

  const { data, error } = await db.auth.admin.generateLink({ type: "recovery", email });
  if (error || !data.properties?.hashed_token) return { error: "Nie udało się wygenerować linku." };

  await logAdminAction({ actorId: admin.id, action: "password_reset_link", targetType: "user", targetId: userId });
  const url = new URL("/auth/confirm", publicEnv().NEXT_PUBLIC_APP_URL);
  url.searchParams.set("token_hash", data.properties.hashed_token);
  url.searchParams.set("type", "recovery");
  url.searchParams.set("next", "/konto/haslo");
  return { link: url.toString(), message: "Link gotowy. Przekaż go użytkownikowi. Działa raz, przez około godzinę." };
}

/** Przywrócenie konta w okresie karencji po prośbie o usunięcie (np. użytkownik się pomylił). */
export async function restoreDeletedAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const userId = idSchema.parse(formData.get("userId"));
  const reason = reasonSchema.safeParse(formData.get("reason"));
  if (!reason.success) return { error: reason.error.issues[0].message };
  if (!(await cancelAccountDeletion(userId))) return { error: "Nie można przywrócić: dane zostały już zanonimizowane." };
  await logAdminAction({ actorId: admin.id, action: "account_restored", targetType: "user", targetId: userId, comment: reason.data });
  refresh(userId);
  return { message: "Konto przywrócone. Użytkownik może się zalogować." };
}
