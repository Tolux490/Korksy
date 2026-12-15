"use client";

import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { CITIES, findCity } from "@/lib/geo";
import { LEVELS } from "@/lib/levels";
import { DAY_PARTS, MODES, RADIUS_OPTIONS, type SearchFilters, WEEKDAYS } from "@/lib/search-params";
import { cn } from "@/lib/utils";
import { addDays } from "@/lib/warsaw-time";

/** Godziny startu lekcji w filtrze "Termin" (7:00–21:00). */
const HOURS = Array.from({ length: 15 }, (_, i) => i + 7);
const PRICE_MIN = 40;
const PRICE_MAX = 250; // skrajna pozycja suwaka = bez limitu
const PRICE_PRESETS = [60, 80, 100, 150];
const RATINGS = [
  { value: "4", label: "4,0+" },
  { value: "4.5", label: "4,5+" },
  { value: "4.8", label: "4,8+" },
];

type PanelId = "forma" | "miejsce" | "cena" | "termin" | "poziom" | "wiecej";

/**
 * Filtry wyszukiwarki: pole wyszukiwania + rząd filtrów, każdy z panelem (na telefonie panel wysuwa się od dołu).
 * Wartości trzymamy w stanie, a do adresu trafiają przez ukryte pola, więc każdy panel może stać w dowolnym miejscu.
 */
export function SearchFiltersForm({
  filters,
  subjects,
  today,
}: {
  filters: SearchFilters;
  subjects: { name: string; slug: string }[];
  activeCount: number;
  /** dzisiejsza data w Polsce (RRRR-MM-DD): najwcześniejszy dzień w "Termin" */
  today: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState<PanelId | null>(null);

  const [q, setQ] = useState(filters.q ?? "");
  const [przedmiot, setPrzedmiot] = useState(filters.przedmiot ?? "");
  const [poziom, setPoziom] = useState(filters.poziom ?? "");
  const [forma, setForma] = useState<string>(filters.forma ?? "");
  const [miasto, setMiasto] = useState(filters.miasto ?? "");
  const [dzielnica, setDzielnica] = useState(filters.dzielnica ?? "");
  const [promien, setPromien] = useState(filters.promien?.toString() ?? "");
  const [cena, setCena] = useState(filters.cena_do ?? PRICE_MAX);
  const [data, setData] = useState(filters.data ?? "");
  const [godzina, setGodzina] = useState(filters.godzina?.toString() ?? "");
  const [dni, setDni] = useState<number[]>(filters.dni);
  const [pory, setPory] = useState<string[]>(filters.pory);
  const [ocena, setOcena] = useState(filters.ocena?.toString() ?? "");
  const [zweryfikowany, setZweryfikowany] = useState(!!filters.zweryfikowany);
  const [proba, setProba] = useState(!!filters.proba);

  const city = findCity(miasto);

  // klik poza filtrami albo Esc zamyka panel
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!formRef.current?.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const submit = () => formRef.current?.requestSubmit();
  /** Wyczyść filtr z panelu i od razu pokaż wyniki. */
  const clearAndApply = (clear: () => void) => {
    flushSync(clear);
    submit();
  };
  const toggle = (id: PanelId) => setOpen((v) => (v === id ? null : id));

  const modeLabel = MODES.find((m) => m.value === forma)?.label;
  const levelLabel = LEVELS.find((l) => l.value === poziom)?.label;
  const placeLabel = city ? [city.name, city.districts.find((d) => d.slug === dzielnica)?.name].filter(Boolean).join(" · ") : undefined;
  const termCount = (data ? 1 : 0) + (godzina ? 1 : 0) + dni.length + pory.length;
  const moreCount = (ocena ? 1 : 0) + (zweryfikowany ? 1 : 0) + (proba ? 1 : 0);
  const anyActive = !!(q || przedmiot || poziom || forma || miasto || cena < PRICE_MAX || termCount || moreCount);

  return (
    <Form ref={formRef} action="/szukaj" className="flex flex-col gap-4" onSubmit={() => setOpen(null)}>
      {/* ukryte pola: dokładnie to, co trafia do adresu */}
      {filters.sort && <input type="hidden" name="sort" value={filters.sort} />}
      {przedmiot && <input type="hidden" name="przedmiot" value={przedmiot} />}
      {poziom && <input type="hidden" name="poziom" value={poziom} />}
      {forma && <input type="hidden" name="forma" value={forma} />}
      {miasto && <input type="hidden" name="miasto" value={miasto} />}
      {miasto && dzielnica && <input type="hidden" name="dzielnica" value={dzielnica} />}
      {miasto && promien && <input type="hidden" name="promien" value={promien} />}
      {cena < PRICE_MAX && <input type="hidden" name="cena_do" value={cena} />}
      {data && <input type="hidden" name="data" value={data} />}
      {godzina && <input type="hidden" name="godzina" value={godzina} />}
      {dni.map((d) => (
        <input key={d} type="hidden" name="dni" value={d} />
      ))}
      {pory.map((p) => (
        <input key={p} type="hidden" name="pory" value={p} />
      ))}
      {ocena && <input type="hidden" name="ocena" value={ocena} />}
      {zweryfikowany && <input type="hidden" name="zweryfikowany" value="1" />}
      {proba && <input type="hidden" name="proba" value="1" />}

      {/* pole wyszukiwania i przedmiot */}
      <div className="bg-card ring-foreground/[0.06] shadow-lift flex flex-col gap-1 rounded-[1.75rem] p-1.5 ring-1 sm:flex-row sm:items-center sm:rounded-full">
        <label className="flex min-w-0 flex-1 items-center gap-3 px-4">
          <Search className="text-muted-foreground size-[1.15rem] shrink-0" aria-hidden />
          <span className="sr-only">Szukaj</span>
          <input
            name="q"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Imię, przedmiot albo cel, np. matura z matematyki"
            maxLength={80}
            className="placeholder:text-muted-foreground h-12 w-full min-w-0 bg-transparent text-[0.95rem] outline-none"
          />
        </label>
        <div className="bg-border hidden h-7 w-px sm:block" aria-hidden />
        <label className="relative flex items-center px-4 sm:w-56">
          <span className="sr-only">Przedmiot</span>
          <select
            value={przedmiot}
            onChange={(e) => setPrzedmiot(e.target.value)}
            className="h-12 w-full cursor-pointer appearance-none bg-transparent pr-6 text-[0.95rem] outline-none"
          >
            <option value="">Wszystkie przedmioty</option>
            {subjects.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </select>
          <ChevronDown className="text-muted-foreground pointer-events-none absolute right-4 size-4" aria-hidden />
        </label>
        <Button type="submit" size="lg" className="sm:h-12">
          Szukaj
        </Button>
      </div>

      {/* rząd filtrów: na telefonie przewijany w bok */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
        <Filter id="forma" open={open} onToggle={toggle} label="Forma zajęć" value={modeLabel}>
          <Panel title="Forma zajęć" onClear={() => clearAndApply(() => setForma(""))} onApply={submit} onClose={() => setOpen(null)}>
            <Options
              value={forma}
              onChange={setForma}
              options={[{ value: "", label: "Dowolna" }, ...MODES.map((m) => ({ value: m.value, label: m.label }))]}
            />
          </Panel>
        </Filter>

        <Filter id="miejsce" open={open} onToggle={toggle} label="Miejsce" value={placeLabel}>
          <Panel
            title="Miejsce"
            onClear={() =>
              clearAndApply(() => {
                setMiasto("");
                setDzielnica("");
                setPromien("");
              })
            }
            onApply={submit}
            onClose={() => setOpen(null)}
          >
            <Select
              label="Miasto"
              value={miasto}
              onChange={(v) => {
                setMiasto(v);
                setDzielnica("");
                setPromien("");
              }}
            >
              <option value="">Dowolne</option>
              {CITIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </Select>
            {city && city.districts.length > 0 && (
              <Select label="Dzielnica" value={dzielnica} onChange={setDzielnica}>
                <option value="">Cała {city.name}</option>
                {city.districts.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.name}
                  </option>
                ))}
              </Select>
            )}
            {city && (
              <div className="flex flex-col gap-2">
                <PanelLabel>W promieniu</PanelLabel>
                <Options
                  value={promien}
                  onChange={setPromien}
                  options={[{ value: "", label: "Tylko tu" }, ...RADIUS_OPTIONS.map((r) => ({ value: String(r), label: `${r} km` }))]}
                />
              </div>
            )}
          </Panel>
        </Filter>

        <Filter id="cena" open={open} onToggle={toggle} label="Cena" value={cena < PRICE_MAX ? `Do ${cena} zł` : undefined}>
          <Panel title="Cena za 60 minut" onClear={() => clearAndApply(() => setCena(PRICE_MAX))} onApply={submit} onClose={() => setOpen(null)}>
            <p className="font-heading text-ink text-2xl font-medium tracking-tight">
              {cena >= PRICE_MAX ? "Bez limitu" : `Do ${cena} zł`}
            </p>
            <input
              type="range"
              aria-label="Maksymalna cena za 60 minut"
              min={PRICE_MIN}
              max={PRICE_MAX}
              step={10}
              value={cena}
              onChange={(e) => setCena(Number(e.target.value))}
              className="accent-primary w-full"
            />
            <Options
              value={String(cena)}
              onChange={(v) => setCena(Number(v))}
              options={[...PRICE_PRESETS.map((p) => ({ value: String(p), label: `do ${p} zł` })), { value: String(PRICE_MAX), label: "Bez limitu" }]}
            />
          </Panel>
        </Filter>

        <Filter id="termin" open={open} onToggle={toggle} label="Termin" value={termCount ? `Termin · ${termCount}` : undefined}>
          <Panel
            title="Kiedy masz czas?"
            onClear={() =>
              clearAndApply(() => {
                setData("");
                setGodzina("");
                setDni([]);
                setPory([]);
              })
            }
            onApply={submit}
            onClose={() => setOpen(null)}
          >
            <div className="flex flex-col gap-2">
              <PanelLabel>Konkretny dzień</PanelLabel>
              <div className="flex gap-2">
                <input
                  type="date"
                  aria-label="Dzień"
                  min={today}
                  max={addDays(today, 30)}
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                  className={FIELD}
                />
                <select aria-label="Godzina" value={godzina} onChange={(e) => setGodzina(e.target.value)} className={cn(FIELD, "w-32 shrink-0")}>
                  <option value="">Godzina</option>
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {h}:00
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <PanelLabel>Dni tygodnia</PanelLabel>
              <div className="grid grid-cols-7 gap-1.5">
                {WEEKDAYS.map((d) => (
                  <Toggle
                    key={d.value}
                    pressed={dni.includes(d.value)}
                    onClick={() => setDni((v) => (v.includes(d.value) ? v.filter((x) => x !== d.value) : [...v, d.value]))}
                    title={d.label}
                    className="px-0"
                  >
                    {d.short}
                  </Toggle>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <PanelLabel>Pora dnia</PanelLabel>
              <div className="flex flex-wrap gap-1.5">
                {DAY_PARTS.map((p) => (
                  <Toggle
                    key={p.value}
                    pressed={pory.includes(p.value)}
                    onClick={() => setPory((v) => (v.includes(p.value) ? v.filter((x) => x !== p.value) : [...v, p.value]))}
                  >
                    {p.label}
                  </Toggle>
                ))}
              </div>
            </div>
          </Panel>
        </Filter>

        <Filter id="poziom" open={open} onToggle={toggle} label="Poziom" value={levelLabel}>
          <Panel title="Poziom nauki" onClear={() => clearAndApply(() => setPoziom(""))} onApply={submit} onClose={() => setOpen(null)}>
            <Options value={poziom} onChange={setPoziom} options={[{ value: "", label: "Dowolny" }, ...LEVELS.map((l) => ({ value: l.value, label: l.label }))]} />
          </Panel>
        </Filter>

        <Filter
          id="wiecej"
          open={open}
          onToggle={toggle}
          label="Więcej"
          value={moreCount ? `Więcej · ${moreCount}` : undefined}
          icon={<SlidersHorizontal className="size-3.5" aria-hidden />}
          alignRight
        >
          <Panel
            title="Więcej filtrów"
            onClear={() =>
              clearAndApply(() => {
                setOcena("");
                setZweryfikowany(false);
                setProba(false);
              })
            }
            onApply={submit}
            onClose={() => setOpen(null)}
          >
            <div className="flex flex-col gap-2">
              <PanelLabel>Minimalna ocena</PanelLabel>
              <Options value={ocena} onChange={setOcena} options={[{ value: "", label: "Dowolna" }, ...RATINGS]} />
            </div>
            <Switch checked={zweryfikowany} onChange={setZweryfikowany} label="Tylko zweryfikowani" hint="Sprawdziliśmy dokumenty korepetytora." />
            <Switch checked={proba} onChange={setProba} label="Lekcja próbna" hint="Pierwsza lekcja taniej albo za darmo." />
          </Panel>
        </Filter>

        {anyActive && (
          <Link
            href={filters.sort ? `/szukaj?sort=${filters.sort}` : "/szukaj"}
            className="text-muted-foreground hover:text-foreground inline-flex h-10 shrink-0 items-center gap-1 px-2 text-sm font-medium underline-offset-4 hover:underline"
          >
            <X className="size-3.5" aria-hidden />
            Wyczyść
          </Link>
        )}
      </div>
    </Form>
  );
}

const FIELD =
  "border-input bg-card hover:border-foreground/25 focus-visible:border-primary focus-visible:ring-primary/15 h-11 w-full min-w-0 rounded-xl border px-3 text-sm outline-none focus-visible:ring-4";

/** Przycisk filtra w rzędzie i jego panel (na komputerze pod przyciskiem, na telefonie od dołu ekranu). */
function Filter({
  id,
  open,
  onToggle,
  label,
  value,
  icon,
  alignRight,
  children,
}: {
  id: PanelId;
  open: PanelId | null;
  onToggle: (id: PanelId) => void;
  label: string;
  /** opis aktywnego filtra; brak = filtr nieustawiony */
  value?: string;
  icon?: React.ReactNode;
  alignRight?: boolean;
  children: React.ReactNode;
}) {
  const isOpen = open === id;
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => onToggle(id)}
        className={cn(
          "inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors",
          value
            ? "border-primary/30 bg-secondary text-secondary-foreground"
            : "border-input bg-card text-foreground hover:border-foreground/30",
          isOpen && "border-foreground/40",
        )}
      >
        {icon}
        {value ?? label}
        <ChevronDown className={cn("size-3.5 opacity-60 transition-transform", isOpen && "rotate-180")} aria-hidden />
      </button>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/25 md:hidden" aria-hidden />
          <div
            role="dialog"
            aria-label={label}
            className={cn(
              "bg-popover ring-foreground/[0.06] shadow-lift z-50 ring-1",
              "fixed inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl pb-[env(safe-area-inset-bottom)]",
              "md:absolute md:inset-x-auto md:top-full md:bottom-auto md:mt-2 md:max-h-none md:w-[22rem] md:overflow-visible md:rounded-2xl md:pb-0",
              alignRight ? "md:right-0" : "md:left-0",
            )}
          >
            {children}
          </div>
        </>
      )}
    </div>
  );
}

function Panel({
  title,
  onClear,
  onApply,
  onClose,
  children,
}: {
  title: string;
  onClear: () => void;
  onApply: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <p className="font-heading text-ink text-lg font-medium tracking-tight">{title}</p>
        <button type="button" onClick={onClose} className="text-muted-foreground hover:bg-muted -mr-2 rounded-full p-2 md:hidden" aria-label="Zamknij">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="flex flex-col gap-5 px-5 pb-5">{children}</div>
      <div className="bg-popover sticky bottom-0 flex items-center justify-between gap-3 border-t px-5 py-3">
        <button type="button" onClick={onClear} className="text-muted-foreground hover:text-foreground text-sm font-medium underline-offset-4 hover:underline">
          Wyczyść
        </button>
        <Button type="button" onClick={onApply}>
          Pokaż wyniki
        </Button>
      </div>
    </div>
  );
}

function PanelLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{children}</p>;
}

/** Wybór jednej opcji jako rząd przycisków. */
function Options({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div role="radiogroup" className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Toggle key={o.value || "any"} role="radio" pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </Toggle>
      ))}
    </div>
  );
}

function Toggle({
  pressed,
  className,
  role,
  ...props
}: React.ComponentProps<"button"> & { pressed: boolean }) {
  return (
    <button
      type="button"
      role={role}
      aria-pressed={role ? undefined : pressed}
      aria-checked={role ? pressed : undefined}
      className={cn(
        "h-9 rounded-full border px-3.5 text-sm transition-colors",
        pressed ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:border-foreground/30",
        className,
      )}
      {...props}
    />
  );
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-2">
      <PanelLabel>{label}</PanelLabel>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(FIELD, "cursor-pointer")}>
        {children}
      </select>
    </label>
  );
}

function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span className="flex flex-col">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-muted-foreground text-xs">{hint}</span>
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className="bg-input peer-checked:bg-primary peer-focus-visible:ring-primary/20 relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors peer-focus-visible:ring-4 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-4"
      />
    </label>
  );
}
