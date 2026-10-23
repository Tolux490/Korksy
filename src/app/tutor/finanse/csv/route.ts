import { type NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { financeCsv, tutorFinanceRows } from "@/lib/tutor-finance";

/** GET /tutor/finanse/csv?rok=2026 — eksport do rozliczeń (SPEC.md "Finanse" pkt 3). */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "tutor" || user.isSuspended) return new NextResponse("Forbidden", { status: 403 });

  const year = Number(request.nextUrl.searchParams.get("rok"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return new NextResponse("Bad request", { status: 400 });
  // rok w czasie polskim (Sylwester o północy UTC+1)
  const from = new Date(Date.UTC(year, 0, 1, -1)).toISOString();
  const to = new Date(Date.UTC(year + 1, 0, 1, -1)).toISOString();

  const rows = await tutorFinanceRows(user.id, from, to);
  return new NextResponse(financeCsv(rows.reverse()), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="korki-finanse-${year}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
