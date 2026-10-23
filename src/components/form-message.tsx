import { cn } from "@/lib/utils";

export function FormMessage({ error, message }: { error?: string; message?: string }) {
  if (!error && !message) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={cn(
        "rounded-lg px-3 py-2 text-sm",
        error ? "bg-destructive/10 text-destructive" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
      )}
    >
      {error ?? message}
    </p>
  );
}
