import { cn } from "@/lib/utils";

/**
 * Znak marki „Kalendarz z k.”: kartka kalendarza z literą k i limonkową kropką.
 * Ta sama geometria jest w ikonach (src/app/icon.tsx, apple-icon.tsx) i w favicon.ico.
 * `inverted` na ciemne tło: biała kartka, k w kolorze ciemnej sekcji.
 */
export function BrandMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  const card = inverted ? "fill-white" : "fill-primary";
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={cn("size-8 shrink-0", className)}>
      <rect x="12" y="20" width="96" height="92" rx="26" className={card} />
      <rect x="34" y="8" width="11" height="24" rx="5.5" className={card} />
      <rect x="75" y="8" width="11" height="24" rx="5.5" className={card} />
      <rect x="36.5" y="14" width="6" height="12" rx="3" className="fill-highlight" />
      <rect x="77.5" y="14" width="6" height="12" rx="3" className="fill-highlight" />
      <path
        d="M42 44V94M70 60 48 76 72 94"
        fill="none"
        strokeWidth="12"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={inverted ? "stroke-[oklch(0.3_0.06_165)]" : "stroke-white"}
      />
      <circle cx="88" cy="89" r="7.5" className="fill-highlight" />
    </svg>
  );
}
