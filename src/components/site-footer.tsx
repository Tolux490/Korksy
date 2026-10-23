import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";
import { LEGAL } from "@/lib/legal";

/** Stopka stron publicznych: dokumenty prawne. */
export function SiteFooter() {
  return (
    <footer className="text-muted-foreground border-t">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-6 text-sm">
        <span>
          © {LEGAL.updatedAt.slice(-4)} {BRAND_NAME}
        </span>
        <Link href="/regulamin" className="hover:text-foreground hover:underline">
          Regulamin
        </Link>
        <Link href="/polityka-prywatnosci" className="hover:text-foreground hover:underline">
          Polityka prywatności
        </Link>
        <Link href="/szukaj" className="hover:text-foreground hover:underline">
          Znajdź korepetytora
        </Link>
      </div>
    </footer>
  );
}
