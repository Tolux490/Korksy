/**
 * Lektor v2. Dwa nagrania tego samego tekstu (ElevenLabs, model eleven_v4, całość w jednym podejściu):
 *  - "oscar": głos Oscar (męski, energiczny), out/v2/lektor-oscar.mp3 przyspieszony ×1,12 (atempo, bez zmiany wysokości)
 *    i znormalizowany do −16 LUFS → public/v2/lektor-oscar.mp3. UŻYWANY.
 *  - "nikola": głos „Nikola – Entuzjastyczna i rzeczowa” ykDBnRZutaXI5uM62p9r, → public/v2/lektor.mp3.
 * Czasy słów z transkrypcji ElevenLabs Scribe (sekundy w ORYGINALNYM nagraniu). Po zmianie nagrania trzeba je wpisać na nowo.
 */
type W = [string, number, number];

const NIKOLA: W[] = [
  ["Dzwonisz", 0, 0.4], ["do", 0.48, 0.56], ["pięciu", 0.64, 0.92], ["korepetytorów…", 0.96, 2.16],
  ["i", 2.2, 2.24], ["nikt", 2.4, 2.64], ["nie", 2.72, 2.8], ["ma", 2.84, 2.88], ["wolnego", 2.96, 3.28], ["terminu?", 3.36, 4.08],
  ["Na", 4.32, 4.4], ["Korksy", 4.48, 4.96], ["od", 5.04, 5.2], ["razu", 5.32, 5.48], ["widzisz,", 5.52, 5.84],
  ["kto", 5.88, 6], ["ma", 6.08, 6.16], ["wolny", 6.24, 6.4], ["termin", 6.48, 6.8], ["w", 6.84, 6.88], ["tym", 6.92, 7], ["tygodniu.", 7.04, 7.64],
  ["Wybierasz", 7.76, 8.16], ["godzinę", 8.24, 8.64], ["i", 8.72, 8.8], ["rezerwujesz", 8.88, 9.36], ["lekcję", 9.4, 9.72], ["w", 9.76, 9.8], ["minutę.", 9.84, 10.32],
  ["Opinie", 10.56, 10.96], ["są", 11.04, 11.2], ["tylko", 11.28, 11.6], ["od", 11.68, 11.76], ["osób", 11.84, 12.08], ["po", 12.12, 12.16], ["prawdziwej", 12.24, 12.68], ["lekcji.", 12.72, 13.28],
  ["Z", 13.44, 13.52], ["korepetytorem", 13.57, 14.16], ["piszesz", 14.24, 14.52], ["na", 14.56, 14.64], ["czacie,", 14.72, 15.2],
  ["a", 15.24, 15.28], ["o", 15.36, 15.44], ["lekcji", 15.48, 15.84], ["przypomnimy", 15.92, 16.44], ["Ci", 16.48, 16.56], ["sami.", 16.64, 17.16],
  ["Korksy.", 17.36, 18], ["Wejdź", 18.16, 18.48], ["i", 18.56, 18.6], ["znajdź", 18.64, 18.96], ["korepetytora", 19.04, 19.68], ["jeszcze", 19.76, 20.08], ["dziś.", 20.16, 20.64],
];

const OSCAR: W[] = [
  ["Dzwonisz", 0, 0.48], ["do", 0.6, 0.72], ["pięciu", 0.84, 1.08], ["korepetytorów…", 1.12, 2.4],
  ["i", 2.44, 2.48], ["nikt", 2.64, 2.96], ["nie", 3.04, 3.12], ["ma", 3.16, 3.2], ["wolnego", 3.28, 3.68], ["terminu?", 3.76, 4.24],
  ["Na", 4.72, 4.88], ["Korksy", 4.96, 5.52], ["od", 5.6, 5.76], ["razu", 5.84, 6.08], ["widzisz,", 6.16, 6.52],
  ["kto", 6.56, 6.72], ["ma", 6.8, 6.88], ["wolny", 6.96, 7.2], ["termin", 7.28, 7.6], ["w", 7.64, 7.68], ["tym", 7.72, 7.8], ["tygodniu.", 7.84, 8.56],
  ["Wybierasz", 8.72, 9.12], ["godzinę", 9.2, 9.6], ["i", 9.76, 9.84], ["rezerwujesz", 9.92, 10.56], ["lekcję", 10.6, 10.92], ["w", 10.96, 11], ["minutę.", 11.04, 11.6],
  ["Opinie", 11.84, 12.32], ["są", 12.4, 12.56], ["tylko", 12.72, 13.04], ["od", 13.12, 13.2], ["osób", 13.28, 13.6], ["po", 13.68, 13.76], ["prawdziwej", 13.84, 14.36], ["lekcji.", 14.4, 15],
  ["Z", 15.12, 15.16], ["korepetytorem", 15.2, 15.92], ["piszesz", 16.08, 16.4], ["na", 16.44, 16.48], ["czacie,", 16.56, 17.2],
  ["a", 17.24, 17.28], ["o", 17.36, 17.44], ["lekcji", 17.52, 17.92], ["przypomnimy", 18.16, 18.72], ["Ci", 18.8, 18.88], ["sami.", 18.96, 19.56],
  ["Korksy.", 19.76, 20.52], ["Wejdź", 20.72, 21.12], ["i", 21.16, 21.2], ["znajdź", 21.36, 21.68], ["korepetytora", 21.72, 22.48], ["jeszcze", 22.64, 22.96], ["dziś.", 23.04, 23.68],
];

const VOICES = {
  oscar: { file: "v2/lektor-oscar.mp3", words: OSCAR, tempo: 1.12 },
  nikola: { file: "v2/lektor.mp3", words: NIKOLA, tempo: 1 },
};

/** Który lektor jest w reklamie. */
export const VOICE: keyof typeof VOICES = "oscar";

export const VOICE_FILE = VOICES[VOICE].file;
const TEMPO = VOICES[VOICE].tempo;
const r2 = (x: number) => Math.round(x * 100) / 100;
/** Słowa z czasami w reklamie (po przyspieszeniu nagrania). */
export const WORDS: W[] = VOICES[VOICE].words.map(([w, a, b]) => [w, r2(a / TEMPO), r2(b / TEMPO)]);

/** Początek / koniec słowa o danym numerze (0–54). */
const at = (i: number) => WORDS[i][1];
const end = (i: number) => WORDS[i][2];

/** Podział napisów na krótkie grupy (liczba słów w każdej), jak w napisach z TikToka/Reelsów. */
export const CHUNKS = [2, 2, 4, 2, 2, 3, 4, 3, 2, 3, 2, 3, 2, 3, 2, 3, 3, 3, 1, 3, 1, 2];

/** Gdzie zaczynają się sceny (sekundy): tuż przed pierwszym słowem nowego zdania. */
export const CUT = {
  search: r2(at(10) - 0.08), // „Na Korksy…” (drop w muzyce)
  book: r2(at(22) - 0.07), // „Wybierasz godzinę…”
  reviews: r2(at(29) - 0.11), // „Opinie są tylko…”
  chat: r2(at(37) - 0.09), // „Z korepetytorem…”
  end: r2(at(48) - 0.11), // „Korksy.”
};

/** Akcenty w obrazie, przypięte do słów. */
export const BEAT = {
  stamp: r2(at(9) - 0.06), // pieczątka „BRAK TERMINÓW” na „terminu?”
  badge: at(31), // plakietka „Tylko po odbytej lekcji” na „tylko”
  notify: at(43), // powiadomienie na „o lekcji przypomnimy”
  logo: at(48), // logo na „Korksy.”
  slogan: r2(at(48) + 0.39),
  button: at(49), // przycisk na „Wejdź”
  tap: r2(at(54) + 0.09), // „kliknięcie” przycisku na „dziś.”
};

/** Całość: muzyka (22 s) startuje 0,3 s po początku, żeby drop wypadł na cięciu ok. 4,3 s. */
export const MUSIC_DELAY = 0.3;
/** Muzyka kończy się mocnym akcentem ok. 20,9 s reklamy, potem cisza; lektor kończy się na końcu ostatniego słowa. */
export const TOTAL_SEC = r2(Math.max(21.7, end(54) + 0.65));
