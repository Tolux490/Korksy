// Składa paczkę dla ElevenLabs: dla-elevenlabs/{nagrania,zrzuty,logo}. node scripts/pack.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const sharp = createRequire("C:/Users/antol/Desktop/korki/package.json")("sharp");
const OUT = "dla-elevenlabs";
const ff = (...a) => execFileSync("npx.cmd", ["remotion", "ffmpeg", "-loglevel", "error", "-y", ...a], { shell: true, stdio: ["ignore", "ignore", "inherit"] });
for (const d of ["nagrania", "zrzuty", "logo"]) { rmSync(`${OUT}/${d}`, { recursive: true, force: true }); mkdirSync(`${OUT}/${d}`, { recursive: true }); }

// nagrania: WebM → MP4 (H.264), bo każdy edytor i ElevenLabs je przyjmie
const CLIPS = {
  "m-szukaj": "telefon-1-wyszukiwanie",
  "m-profil": "telefon-2-profil-i-rezerwacja",
  "m-czat": "telefon-3-czat",
  "d-szukaj": "komputer-1-wyszukiwarka",
  "d-profil": "komputer-2-profil-i-terminy",
  "d-kalendarz": "komputer-3-kalendarz-korepetytora",
};
for (const [id, name] of Object.entries(CLIPS)) {
  ff("-i", `public/footage/${id}.webm`, "-c:v", "libx264", "-crf", "17", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${OUT}/nagrania/${name}.mp4`);
}

// zrzuty: wybrane klatki z nagrań
const SHOTS = [
  ["m-szukaj", 0.4, "telefon-1-strona-glowna"],
  ["m-szukaj", 5.2, "telefon-2-wyniki-wyszukiwania"],
  ["m-profil", 0.4, "telefon-3-profil-korepetytorki"],
  ["m-profil", 7.4, "telefon-4-wybrany-termin"],
  ["m-profil", 12.9, "telefon-5-formularz-rezerwacji"],
  ["m-czat", 7.2, "telefon-6-czat"],
  ["d-szukaj", 0.4, "komputer-1-wyszukiwarka"],
  ["d-szukaj", 2.9, "komputer-2-filtr-terminu"],
  ["d-profil", 0.4, "komputer-3-profil"],
  ["d-profil", 7.2, "komputer-4-wybrany-termin"],
  ["d-kalendarz", 0.5, "komputer-5-kalendarz-korepetytora"],
];
for (const [id, t, name] of SHOTS) ff("-ss", String(t), "-i", `public/footage/${id}.webm`, "-frames:v", "1", `${OUT}/zrzuty/${name}.png`);

// logo
const G = "#006d48", L = "#d9ef7c", IV = "#fbfaf6";
const body = (card, k) => `<rect x="12" y="20" width="96" height="92" rx="26" fill="${card}"/><rect x="34" y="8" width="11" height="24" rx="5.5" fill="${card}"/><rect x="75" y="8" width="11" height="24" rx="5.5" fill="${card}"/><rect x="36.5" y="14" width="6" height="12" rx="3" fill="${L}"/><rect x="77.5" y="14" width="6" height="12" rx="3" fill="${L}"/><path d="M42 44V94M70 60 48 76 72 94" fill="none" stroke="${k}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><circle cx="88" cy="89" r="7.5" fill="${L}"/>`;
const svg = (inner, vb = "0 0 120 120") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${inner}</svg>`;
const marks = {
  "korksy-znak": svg(body(G, "#fff")),
  "korksy-znak-na-ciemne-tlo": svg(body("#fff", "#043726")),
  "korksy-ikona-aplikacji": svg(`<rect x="-30" y="-30" width="180" height="180" fill="${IV}"/>` + body(G, "#fff"), "-30 -30 180 180"),
};
for (const [name, s] of Object.entries(marks)) {
  writeFileSync(`${OUT}/logo/${name}.svg`, s);
  await sharp(Buffer.from(s), { density: 1200 }).resize(1024, 1024).png().toFile(`${OUT}/logo/${name}.png`);
}
console.log("ok");
