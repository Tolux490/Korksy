import { FPS } from "./theme";

/**
 * Sceny z SCENARIUSZ.md. Głos sceny N: public/vo/0N.mp3 (01.mp3 ... 07.mp3).
 * Gdy plik jest, scena trwa tyle, ile nagranie (+ LEAD + PAD). Gdy go nie ma, używa `sec` (szacunek).
 * W napisie *gwiazdki* oznaczają słowa z limonkowym zakreślaczem, \n to nowa linia.
 */
export const SCENES = [
  { id: "hook", sec: 2.6, vo: "Pięć telefonów. Zero wolnych terminów.", caption: "5 telefonów.\n*0 terminów.*" },
  { id: "search", sec: 2.7, vo: "Na Korksy wpisujesz przedmiot i miasto…", caption: "Wpisz *przedmiot*\n*i miasto*" },
  { id: "results", sec: 3.3, vo: "…i od razu widzisz, kto ma wolny termin w tym tygodniu.", caption: "*Wolne terminy*\nod razu" },
  { id: "profile", sec: 4.1, vo: "Opinie są tylko od osób po lekcji. Wybierasz godzinę i gotowe.", caption: "Opinie\n*tylko po lekcji*" },
  { id: "devices", sec: 2.4, vo: "Działa na telefonie i na komputerze.", caption: "*Telefon*\ni *komputer*" },
  { id: "chat", sec: 4.0, vo: "Z korepetytorem piszesz na czacie, a o lekcji przypomnimy Ci sami.", caption: "*Czat*\ni przypomnienia" },
  { id: "end", sec: 2.8, vo: "Korksy. Korepetytor z wolnym terminem.", caption: "" },
] as const;

export type SceneId = (typeof SCENES)[number]["id"];

/** Głos to jedno nagranie pocięte w pauzach (scripts/split-vo.mjs), więc sceny stykają się bez dodatkowych przerw. */
export const LEAD = 0;
export const PAD = 0;
/** Ostatnia plansza zostaje dłużej na ekranie. */
export const END_HOLD = 36;

/** Podkład muzyczny (opcjonalny), przyciszany pod głosem w Ad.tsx. */
export const MUSIC_FILE = "muzyka.mp3";

export const voFile = (i: number) => `vo/${String(i + 1).padStart(2, "0")}.mp3`;

export function sceneFrames(voSec: number | null, fallbackSec: number) {
  return Math.ceil((voSec ?? fallbackSec) * FPS) + LEAD + PAD;
}

export type Slot = { id: SceneId; from: number; dur: number; caption: string };

export function layout(vo: (number | null)[]): Slot[] {
  let from = 0;
  return SCENES.map((s, i) => {
    const dur = sceneFrames(vo[i] ?? null, s.sec) + (i === SCENES.length - 1 ? END_HOLD : 0);
    const item = { id: s.id, from, dur, caption: s.caption };
    from += dur;
    return item;
  });
}

export const totalFrames = (vo: (number | null)[]) => layout(vo).reduce((a, s) => a + s.dur, 0);
