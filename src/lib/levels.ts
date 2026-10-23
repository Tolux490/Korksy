/** Poziomy nauki (enum student_level) z etykietami ze SPEC.md. */
export const LEVELS = [
  { value: "kl_1_3", label: "Klasy 1–3" },
  { value: "kl_4_8", label: "Klasy 4–8" },
  { value: "egzamin_8", label: "Egzamin ósmoklasisty" },
  { value: "liceum", label: "Liceum / technikum" },
  { value: "matura_podst", label: "Matura podstawowa" },
  { value: "matura_rozsz", label: "Matura rozszerzona" },
  { value: "studia", label: "Studia" },
  { value: "dorosli", label: "Dorośli" },
] as const;

export type StudentLevel = (typeof LEVELS)[number]["value"];
export const LEVEL_VALUES = LEVELS.map((l) => l.value) as [StudentLevel, ...StudentLevel[]];

export function levelLabel(value: string): string {
  return LEVELS.find((l) => l.value === value)?.label ?? value;
}
