// Głos lektora z ElevenLabs (klucz: ELEVENLABS_API_KEY w .env).
//
//   node scripts/voice.mjs glosy                 → polskie głosy z biblioteki ElevenLabs i głosy z konta (id, opis)
//   node scripts/voice.mjs probka <id> [<id>…]   → linia 1 każdym głosem do out/probki/<id>.mp3
//   node scripts/voice.mjs lektor <id>           → 7 linii z LEKTOR.txt do public/vo/01.mp3 … 07.mp3
//
// Głos z biblioteki (nie z konta) skrypt najpierw dodaje do konta, bo API mówi tylko głosami z konta.
// Ustawienia jak w SCENARIUSZ.md: Multilingual v2, stability 0,45, similarity 0,75, style 0,1.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const KEY = env.ELEVENLABS_API_KEY;
if (!KEY) throw new Error("Brak klucza: wklej go w .env po ELEVENLABS_API_KEY=");

const API = "https://api.elevenlabs.io";
const MODEL = "eleven_multilingual_v2";
const SETTINGS = { stability: 0.45, similarity_boost: 0.75, style: 0.1, use_speaker_boost: true, speed: 1.0 };
const LINES = readFileSync("LEKTOR.txt", "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

async function api(path, init = {}) {
  const res = await fetch(API + path, { ...init, headers: { "xi-api-key": KEY, "Content-Type": "application/json", ...init.headers } });
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
  return res;
}

async function accountVoices() {
  const { voices } = await (await api("/v1/voices")).json();
  return voices;
}

async function sharedPolish() {
  const q = new URLSearchParams({ language: "pl", page_size: "40", sort: "usage_character_count_1y" });
  const { voices } = await (await api(`/v1/shared-voices?${q}`)).json();
  return voices;
}

/** Głos z biblioteki trzeba dodać do konta, zanim da się nim mówić przez API. */
async function ensureInAccount(id) {
  const mine = await accountVoices();
  if (mine.some((v) => v.voice_id === id)) return id;
  const shared = (await sharedPolish()).find((v) => v.voice_id === id);
  if (!shared) throw new Error(`Głosu ${id} nie ma na koncie ani w polskiej bibliotece (node scripts/voice.mjs glosy).`);
  const res = await api(`/v1/voices/add/${shared.public_owner_id}/${id}`, { method: "POST", body: JSON.stringify({ new_name: `Korksy: ${shared.name}` }) });
  const { voice_id } = await res.json();
  console.log(`dodano do konta: ${shared.name} (${voice_id})`);
  return voice_id;
}

async function speak(voiceId, text, prev, next) {
  const res = await api(`/v1/text-to-speech/${voiceId}?output_format=mp3_44100_192`, {
    method: "POST",
    body: JSON.stringify({ text, model_id: MODEL, voice_settings: SETTINGS, previous_text: prev, next_text: next, language_code: "pl" }),
  });
  return Buffer.from(await res.arrayBuffer());
}

const [cmd, ...ids] = process.argv.slice(2);

if (cmd === "glosy") {
  console.log("Z konta:");
  for (const v of await accountVoices()) console.log(`  ${v.voice_id}  ${v.name}  ${Object.values(v.labels ?? {}).join(", ")}`);
  console.log("\nPolskie z biblioteki (najczęściej używane):");
  for (const v of await sharedPolish())
    console.log(`  ${v.voice_id}  ${v.name}  ${[v.gender, v.age, v.accent, v.use_case].filter(Boolean).join(", ")}  ${v.description?.slice(0, 70) ?? ""}`);
} else if (cmd === "probka" && ids.length) {
  mkdirSync("out/probki", { recursive: true });
  for (const id of ids) {
    const voice = await ensureInAccount(id);
    writeFileSync(`out/probki/${id}.mp3`, await speak(voice, LINES[0], undefined, LINES[1]));
    console.log(`out/probki/${id}.mp3`);
  }
} else if (cmd === "lektor" && ids.length === 1) {
  const voice = await ensureInAccount(ids[0]);
  mkdirSync("public/vo", { recursive: true });
  for (let i = 0; i < LINES.length; i++) {
    const file = `public/vo/${String(i + 1).padStart(2, "0")}.mp3`;
    writeFileSync(file, await speak(voice, LINES[i], LINES[i - 1], LINES[i + 1]));
    console.log(file);
  }
} else {
  console.log("Użycie: node scripts/voice.mjs glosy | probka <id> [<id>…] | lektor <id>");
}
