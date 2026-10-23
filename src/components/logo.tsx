import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="font-heading text-lg font-bold tracking-tight">
      {BRAND_NAME}
    </Link>
  );
}
