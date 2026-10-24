import { NextResponse } from "next/server";
import { APP_LINK_PREFIXES } from "../../../../mobile/src/lib/app-links";

/**
 * Universal Links (iPhone): które adresy strony otwiera aplikacja Korki. Wymaga APPLE_TEAM_ID
 * (Apple Developer → Membership); bez niego 404 i linki zwyczajnie otwierają stronę.
 */
export function GET() {
  const team = process.env.APPLE_TEAM_ID;
  if (!team) return new NextResponse("Not found", { status: 404 });
  return NextResponse.json({
    applinks: {
      details: [{ appIDs: [`${team}.pl.korki.app`], components: APP_LINK_PREFIXES.map((path) => ({ "/": path })) }],
    },
  });
}
