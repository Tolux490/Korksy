import { NextResponse } from "next/server";

/**
 * App Links (Android): strona potwierdza, że aplikacja pl.korksy.app może otwierać jej linki.
 * ANDROID_CERT_SHA256: odcisk certyfikatu z EAS (eas credentials) albo Google Play (kilka po przecinku).
 */
export function GET() {
  const fingerprints = (process.env.ANDROID_CERT_SHA256 ?? "").split(",").map((f) => f.trim()).filter(Boolean);
  if (!fingerprints.length) return new NextResponse("Not found", { status: 404 });
  return NextResponse.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: "pl.korksy.app", sha256_cert_fingerprints: fingerprints },
    },
  ]);
}
