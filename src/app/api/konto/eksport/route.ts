import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { buildDataExport, exportFileName } from "@/lib/data-export";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

/** GET /api/konto/eksport — wszystkie dane zalogowanego użytkownika w jednym pliku JSON (RODO art. 15 i 20). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await allow("dataExport", user.id))) return NextResponse.json({ error: TOO_MANY }, { status: 429 });

  const data = await buildDataExport(await createClient(), user);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName()}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
