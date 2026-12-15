// Tnie jedno nagranie całego lektora na sceny: node scripts/split-vo.mjs out/lektor-calosc/a.mp3 [wzmocnienie dB=12] [--cuts=2.56,4.93,…]
// --cuts = ręczne granice w sekundach (6 liczb), gdy automat pomyli pauzę akapitu z pauzą w zdaniu (np. po „Korksy.”).
// Szuka pauz (silencedetect), wybiera 6 granic najbliższych proporcjom długości tekstu z LEKTOR.txt i tnie w środku pauz.
// Kawałki sklejone razem dają dokładnie oryginał, więc w filmie (LEAD=0, PAD=0) głos płynie bez przerw, jak został nagrany.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
const argv = process.argv.slice(2);
const manual = argv.find((a) => a.startsWith("--cuts="))?.slice(7).split(",").map(Number);
const [src, gainArg = "12"] = argv.filter((a) => !a.startsWith("--"));
const run = (args) => execFileSync("npx.cmd", ["remotion", ...args], { shell: true, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const total = parseFloat(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src]));
// silencedetect pisze na stderr
const text = spawnSync("npx.cmd", ["remotion", "ffmpeg", "-hide_banner", "-i", src, "-af", "silencedetect=noise=-40dB:d=0.1", "-f", "null", "-"], { shell: true, encoding: "utf8" }).stderr;
const starts = [...text.matchAll(/silence_start: ([\d.]+)/g)].map((m) => +m[1]);
const ends = [...text.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
const pauses = starts.map((s, i) => ({ s, e: ends[i] ?? total, mid: (s + (ends[i] ?? total)) / 2 })).filter((p) => p.s > 0.05 && p.e < total - 0.05);
const lines = readFileSync("LEKTOR.txt", "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const chars = lines.map((l) => l.length);
const sum = chars.reduce((a, b) => a + b, 0);
// Dynamicznie: wybierz rosnący ciąg lines.length-1 pauz minimalizujący odchyłkę od oczekiwanych granic,
// z premią za dłuższą pauzę (granica akapitu zwykle jest dłuższa niż przecinek).
const expected = [];
let acc = 0;
for (let i = 0; i < lines.length - 1; i++) { acc += chars[i]; expected.push((acc / sum) * total); }
const K = expected.length, N = pauses.length;
const cost = (k, j) => Math.abs(pauses[j].mid - expected[k]) - 1.5 * (pauses[j].e - pauses[j].s);
const best = Array.from({ length: K }, () => Array(N).fill(Infinity));
const prev = Array.from({ length: K }, () => Array(N).fill(-1));
for (let j = 0; j < N; j++) best[0][j] = cost(0, j);
for (let k = 1; k < K; k++)
  for (let j = k; j < N; j++)
    for (let i = k - 1; i < j; i++)
      if (best[k - 1][i] + cost(k, j) < best[k][j]) { best[k][j] = best[k - 1][i] + cost(k, j); prev[k][j] = i; }
let j = best[K - 1].indexOf(Math.min(...best[K - 1]));
const cutIdx = [];
for (let k = K - 1; k >= 0; k--) { cutIdx.unshift(j); j = prev[k][j]; }
const cuts = [0, ...(manual ?? cutIdx.map((i) => pauses[i].mid)), total];
if (cuts.length !== lines.length + 1) throw new Error(`Potrzeba ${lines.length - 1} granic, jest ${cuts.length - 2}.`);
mkdirSync("public/vo", { recursive: true });
for (let i = 0; i < lines.length; i++) {
  const out = `public/vo/${String(i + 1).padStart(2, "0")}.mp3`;
  execFileSync("npx.cmd", ["remotion", "ffmpeg", "-loglevel", "error", "-y", "-i", src, "-ss", cuts[i].toFixed(3), "-to", cuts[i + 1].toFixed(3),
    "-af", `volume=${gainArg}dB`, "-c:a", "libmp3lame", "-b:a", "192k", out], { shell: true });
  console.log(`${out}  ${cuts[i].toFixed(2)}–${cuts[i + 1].toFixed(2)} s  „${lines[i]}”`);
}
