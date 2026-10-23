import { cn } from "@/lib/utils";

/**
 * Natywny <select> w stylu pól shadcn. Natywny, bo na telefonie daje systemowy
 * wybierak i działa w formularzach GET bez JavaScriptu.
 */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full min-w-0 rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3 disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
