import { cn } from "@/lib/utils";

/** Zdjęcie korepetytora albo inicjały na kolorowym tle (kolor stały dla danej osoby). */
export function TutorAvatar({
  name,
  photoUrl,
  size = "md",
  className,
}: {
  name: string;
  photoUrl?: string | null;
  size?: "md" | "lg";
  className?: string;
}) {
  const dimension = size === "lg" ? "size-24 text-2xl" : "size-16 text-lg";
  if (photoUrl) {
    // Zwykły <img>: zdjęcia leżą w Supabase Storage, a domena projektu zależy od środowiska.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photoUrl} alt={name} className={cn(dimension, "shrink-0 rounded-full object-cover", className)} />;
  }
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const hue = [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360;
  return (
    <div
      aria-hidden
      className={cn(dimension, "flex shrink-0 items-center justify-center rounded-full font-semibold", className)}
      style={{ backgroundColor: `oklch(0.92 0.05 ${hue})`, color: `oklch(0.35 0.08 ${hue})` }}
    >
      {initials}
    </div>
  );
}
