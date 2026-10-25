"use client";

import { SlidersHorizontal } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { CITIES, findCity } from "@/lib/geo";
import { LEVELS } from "@/lib/levels";
import { DAY_PARTS, MODES, RADIUS_OPTIONS, type SearchFilters, WEEKDAYS } from "@/lib/search-params";
import { cn } from "@/lib/utils";
import { addDays } from "@/lib/warsaw-time";

/** Godziny startu lekcji w filtrze "Kiedy?" (7:00–21:00). */
const HOURS = Array.from({ length: 15 }, (_, i) => i + 7);
const PRICE_MIN = 40;
const PRICE_MAX = 250; // skrajna pozycja suwaka = bez limitu
const RATINGS = [
  { value: "4", label: "4,0+" },
  { value: "4.5", label: "4,5+" },
  { value: "4.8", label: "4,8+" },
];

export function SearchFiltersForm({
  filters,
  subjects,
  activeCount,
  today,
}: {
  filters: SearchFilters;
  subjects: { name: string; slug: string }[];
  activeCount: number;
  /** dzisiejsza data w Polsce (RRRR-MM-DD): najwcześniejszy dzień w "Kiedy?" */
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [citySlug, setCitySlug] = useState(filters.miasto ?? "");
  const [price, setPrice] = useState(filters.cena_do ?? PRICE_MAX);
  const city = findCity(citySlug);

  return (
    <div>
      <Button
        type="button"
        variant="outline"
        className="w-full md:hidden"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <SlidersHorizontal aria-hidden />
        Filtry{activeCount > 0 ? ` (${activeCount})` : ""}
      </Button>

      <Form action="/szukaj" className={cn("mt-4 flex-col gap-5 md:mt-0 md:flex", open ? "flex" : "hidden")}>
        {filters.sort && <input type="hidden" name="sort" value={filters.sort} />}

        <Field label="Szukaj" htmlFor="q">
          <Input id="q" name="q" type="search" defaultValue={filters.q ?? ""} placeholder="Imię, przedmiot, np. matura" maxLength={80} />
        </Field>

        <Field label="Przedmiot" htmlFor="przedmiot">
          <NativeSelect id="przedmiot" name="przedmiot" defaultValue={filters.przedmiot ?? ""}>
            <option value="">Wszystkie</option>
            {subjects.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Poziom" htmlFor="poziom">
          <NativeSelect id="poziom" name="poziom" defaultValue={filters.poziom ?? ""}>
            <option value="">Dowolny</option>
            {LEVELS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Forma zajęć" htmlFor="forma">
          <NativeSelect id="forma" name="forma" defaultValue={filters.forma ?? ""}>
            <option value="">Dowolna</option>
            {MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field label="Miasto" htmlFor="miasto">
          <NativeSelect id="miasto" name="miasto" value={citySlug} onChange={(e) => setCitySlug(e.target.value)}>
            <option value="">Dowolne</option>
            {CITIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>

        {city && city.districts.length > 0 && (
          <Field label="Dzielnica" htmlFor="dzielnica">
            <NativeSelect
              id="dzielnica"
              name="dzielnica"
              key={city.slug}
              defaultValue={filters.miasto === city.slug ? (filters.dzielnica ?? "") : ""}
            >
              <option value="">Cała {city.name}</option>
              {city.districts.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}

        {city && (
          <Field label="W promieniu" htmlFor="promien">
            <NativeSelect id="promien" name="promien" defaultValue={filters.promien?.toString() ?? ""}>
              <option value="">Tylko to miejsce</option>
              {RADIUS_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  do {r} km
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}

        <Field label={`Cena za 60 min: ${price >= PRICE_MAX ? "bez limitu" : `do ${price} zł`}`} htmlFor="cena_do">
          <input
            id="cena_do"
            type="range"
            min={PRICE_MIN}
            max={PRICE_MAX}
            step={10}
            value={price}
            onChange={(e) => setPrice(Number(e.target.value))}
            // bez atrybutu name na skrajnej pozycji — wtedy filtr nie trafia do adresu
            name={price >= PRICE_MAX ? undefined : "cena_do"}
            className="accent-primary w-full"
          />
        </Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Kiedy?</legend>
          <p className="text-muted-foreground -mt-1 text-xs">Tylko korepetytorzy z wolną lekcją w tym dniu (i godzinie).</p>
          <div className="flex gap-2">
            <Input name="data" type="date" aria-label="Dzień" min={today} max={addDays(today, 30)} defaultValue={filters.data ?? ""} className="flex-1" />
            <NativeSelect name="godzina" aria-label="Godzina" defaultValue={filters.godzina?.toString() ?? ""}>
              <option value="">Dowolna godzina</option>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h}:00
                </option>
              ))}
            </NativeSelect>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Dni</legend>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((d) => (
              <Chip key={d.value} name="dni" value={String(d.value)} label={d.short} title={d.label} checked={filters.dni.includes(d.value)} />
            ))}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Pora dnia</legend>
          <div className="flex flex-wrap gap-1.5">
            {DAY_PARTS.map((p) => (
              <Chip key={p.value} name="pory" value={p.value} label={p.label} checked={filters.pory.includes(p.value)} />
            ))}
          </div>
        </fieldset>

        <Field label="Minimalna ocena" htmlFor="ocena">
          <NativeSelect id="ocena" name="ocena" defaultValue={filters.ocena?.toString() ?? ""}>
            <option value="">Dowolna</option>
            {RATINGS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <div className="flex flex-col gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="zweryfikowany" value="1" defaultChecked={!!filters.zweryfikowany} className="accent-primary" />
            Tylko zweryfikowani
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="proba" value="1" defaultChecked={!!filters.proba} className="accent-primary" />
            Lekcja próbna dostępna
          </label>
        </div>

        <div className="flex gap-2">
          <Button type="submit" className="flex-1" onClick={() => setOpen(false)}>
            Pokaż wyniki
          </Button>
          <Link href="/szukaj" className={buttonVariants({ variant: "ghost" })}>
            Wyczyść
          </Link>
        </div>
      </Form>
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

function Chip({
  name,
  value,
  label,
  title,
  checked,
}: {
  name: string;
  value: string;
  label: string;
  title?: string;
  checked: boolean;
}) {
  return (
    <label title={title} className="cursor-pointer">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="peer sr-only" />
      <span className="peer-checked:bg-primary peer-checked:text-primary-foreground peer-checked:border-primary peer-focus-visible:ring-ring/50 inline-block rounded-full border px-3 py-1 text-xs peer-focus-visible:ring-3">
        {label}
      </span>
    </label>
  );
}
