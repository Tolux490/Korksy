import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

const schema = z.object({
  fullName: z.string().trim().min(2, { error: "Podaj imię i nazwisko." }).max(120),
  phone: optional(20).refine((v) => v === null || /^\+?[\d\s-]{7,20}$/.test(v), { error: "Numer telefonu wygląda na niepoprawny." }),
  city: optional(80),
  marketing: z.boolean().default(false),
});

/** GET /api/v1/me/profile — dane konta do edycji (jak /konto na stronie). */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const { data } = await auth.supabase.from("profiles").select("full_name, phone, city, marketing_consent, created_at").eq("id", auth.user.id).single();
  return apiJson({
    fullName: data?.full_name ?? auth.user.fullName,
    email: auth.user.email,
    phone: data?.phone ?? null,
    city: data?.city ?? null,
    marketing: data?.marketing_consent ?? false,
    createdAt: data?.created_at ?? null,
  });
}

/** PUT /api/v1/me/profile — zapis (grant kolumnowy: imię, telefon, miasto, zgoda; konto dziecka tylko imię). */
export async function PUT(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const { error } = await auth.supabase
    .from("profiles")
    .update(
      auth.user.role === "student_minor"
        ? { full_name: body.fullName }
        : { full_name: body.fullName, phone: body.phone, city: body.city, marketing_consent: body.marketing },
    )
    .eq("id", auth.user.id);
  return error ? apiError(422, "rejected", "Nie udało się zapisać zmian.") : apiJson({ message: "Zapisano." });
}
