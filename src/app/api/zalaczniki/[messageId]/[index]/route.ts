import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ATTACHMENT_BUCKET, type ChatAttachment } from "@/lib/chat";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/zalaczniki/<wiadomość>/<nr> — pobranie załącznika z czatu.
 * Dostęp sprawdza RLS wiadomości (tylko uczestnicy rozmowy i admin); plik wydajemy
 * krótkim podpisanym linkiem z prywatnego bucketu.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/zalaczniki/[messageId]/[index]">) {
  const { messageId, index } = await ctx.params;
  const i = Number(index);
  if (!z.uuid().safeParse(messageId).success || !Number.isInteger(i) || i < 0) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: message } = await supabase.from("messages").select("attachments").eq("id", messageId).maybeSingle();
  const attachment = (Array.isArray(message?.attachments) ? (message.attachments as unknown as ChatAttachment[]) : [])[i];
  if (!attachment) return new NextResponse("Not found", { status: 404 });

  const { data } = await createAdminClient()
    .storage.from(ATTACHMENT_BUCKET)
    // zdjęcia i PDF w podglądzie przeglądarki; ?pobierz=1 wymusza zapis pliku pod jego nazwą
    .createSignedUrl(attachment.path, 60, request.nextUrl.searchParams.get("pobierz") ? { download: attachment.name } : undefined);
  if (!data?.signedUrl) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "private, no-store" } });
}
