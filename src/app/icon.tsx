import { ImageResponse } from "next/og";
import { BRAND_NAME } from "@/lib/brand";

/** Ikony aplikacji (karta przeglądarki, instalacja na Androidzie): /icon/192 i /icon/512. Litera z nazwy marki. */
export function generateImageMetadata() {
  return [192, 512].map((px) => ({ id: String(px), size: { width: px, height: px }, contentType: "image/png" }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const px = Number(await id);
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
          fontSize: px * 0.6,
          fontWeight: 700,
          // bez zaokrągleń: Android sam przycina ikonę (maskable), zapas ~20% na brzegach
        }}
      >
        {BRAND_NAME.charAt(0).toUpperCase()}
      </div>
    ),
    { width: px, height: px },
  );
}
