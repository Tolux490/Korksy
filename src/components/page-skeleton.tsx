import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";

/** Szkielet treści na czas ładowania (loading.tsx) — nawigacja reaguje od razu, zamiast czekać na serwer. */
export function PageSkeleton({ rows = 4, tiles = false }: { rows?: number; tiles?: boolean }) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Ładowanie">
      <Skeleton className="h-8 w-56" />
      {tiles && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      )}
      <div className="flex flex-col gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>
    </div>
  );
}

/** Strony publiczne mają nagłówek w treści strony — szkielet pokazuje go od razu. */
export function PublicPageSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <>
      <header className="bg-background/95 sticky top-0 z-10 border-b">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center px-4">
          <Logo />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-6">
        <PageSkeleton rows={rows} />
      </main>
    </>
  );
}
