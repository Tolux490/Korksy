import { ImageResponse } from "next/og";
import { BRAND_NAME } from "@/lib/brand";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Ikona na ekranie początkowym iPhone'a (iOS sam zaokrągla rogi). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a0a0a",
          color: "#ffffff",
          fontSize: 110,
          fontWeight: 700,
        }}
      >
        {BRAND_NAME.charAt(0).toUpperCase()}
      </div>
    ),
    size,
  );
}
