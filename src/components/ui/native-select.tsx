import { cn } from "@/lib/utils";

/**
 * Natywny <select> w stylu pól shadcn. Natywny, bo na telefonie daje systemowy
 * wybierak i działa w formularzach GET bez JavaScriptu.
 */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "border-input bg-card hover:border-foreground/25 focus-visible:border-primary focus-visible:ring-primary/15 h-11 w-full min-w-0 cursor-pointer rounded-xl border px-3.5 text-sm shadow-xs transition-[border-color,box-shadow] outline-none focus-visible:ring-4 disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
