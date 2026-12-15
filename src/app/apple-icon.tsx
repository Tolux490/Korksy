import { ImageResponse } from "next/og";
import { BrandIcon } from "@/components/brand-icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Ikona na ekranie początkowym iPhone'a (iOS sam zaokrągla rogi). */
export default function AppleIcon() {
  return new ImageResponse(<BrandIcon px={180} mark={0.72} />, size);
}
