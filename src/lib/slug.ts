/** Lustro public.slugify z bazy: "Praga-Południe" -> "praga-poludnie". */
export function slugify(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻäöüéè]/g, (ch) => SLUG_MAP[ch] ?? ch)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const SLUG_MAP: Record<string, string> = {
  ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z",
  Ą: "A", Ć: "C", Ę: "E", Ł: "L", Ń: "N", Ó: "O", Ś: "S", Ź: "Z", Ż: "Z",
  ä: "a", ö: "o", ü: "u", é: "e", è: "e",
};
