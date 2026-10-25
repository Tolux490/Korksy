/** Przedmioty, które interesują rodzica / ucznia: pokażemy je na początku wyszukiwarki i w aplikacji. Można pominąć. */
export function InterestPicker({
  subjects,
  legend,
  selected = [],
  hint = "Opcjonalnie. Możesz to zmienić później w ustawieniach konta.",
}: {
  subjects: { slug: string; name: string }[];
  legend: string;
  selected?: string[];
  hint?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <p className="text-muted-foreground -mt-1 text-xs">{hint}</p>
      <div className="flex flex-wrap gap-2">
        {subjects.map((s) => (
          <label key={s.slug} className="has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground not-has-checked:hover:bg-muted has-focus-visible:ring-ring has-focus-visible:ring-2 cursor-pointer rounded-full border px-3 py-1.5 text-sm transition-colors">
            <input type="checkbox" name="interests" value={s.slug} defaultChecked={selected.includes(s.slug)} className="sr-only" />
            {s.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
