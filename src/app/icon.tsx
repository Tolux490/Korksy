import { ImageResponse } from "next/og";
import { BrandIcon } from "@/components/brand-icon";

/** Ikony aplikacji (instalacja na Androidzie, PWA): /icon/192 i /icon/512. Favicon karty to src/app/favicon.ico. */
export function generateImageMetadata() {
  return [192, 512].map((px) => ({ id: String(px), size: { width: px, height: px }, contentType: "image/png" }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const px = Number(await id);
  // bez zaokrągleń: Android sam przycina ikonę (maskable), znak mieści się w bezpiecznym kole ~60%
  return new ImageResponse(<BrandIcon px={px} mark={0.6} />, { width: px, height: px });
}
