import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Znak + napis „korksy.” z limonkową kropką. `inverted` na ciemne tło. */
export function Logo({ href = "/", className, inverted = false }: { href?: string; className?: string; inverted?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2", className)} aria-label={`${BRAND_NAME}, strona główna`}>
      <BrandMark inverted={inverted} />
      <span
        aria-hidden
        className={cn("font-heading text-[1.3rem] leading-none font-semibold tracking-[-0.03em]", inverted ? "text-white" : "text-ink")}
      >
        {BRAND_NAME.toLowerCase()}
        <span className={inverted ? "text-highlight" : "text-[oklch(0.76_0.16_125)]"}>.</span>
      </span>
    </Link>
  );
}
