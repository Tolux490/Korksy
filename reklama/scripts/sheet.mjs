// Podgląd ujęcia: kilka klatek obok siebie (out/check/<id>.png). node scripts/sheet.mjs m-szukaj [liczba]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
const sharp = createRequire("C:/Users/antol/Desktop/korki/package.json")("sharp");
const [id, n = "5"] = process.argv.slice(2);
const src = `public/footage/${id}.webm`;
mkdirSync("out/check", { recursive: true });
const info = execFileSync("npx.cmd", ["remotion", "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src], { shell: true }).toString().trim();
const dur = parseFloat(info);
const count = Number(n);
const tiles = [];
for (let i = 0; i < count; i++) {
  const t = ((i + 0.5) * dur) / count;
  const file = `out/check/${id}-${i}.png`;
  execFileSync("npx.cmd", ["remotion", "ffmpeg", "-loglevel", "error", "-y", "-ss", t.toFixed(2), "-i", src, "-frames:v", "1", file], { shell: true });
  tiles.push(await sharp(file).resize({ height: 640 }).png().toBuffer());
}
const metas = await Promise.all(tiles.map((b) => sharp(b).metadata()));
const width = metas.reduce((a, m) => a + m.width + 10, 0);
await sharp({ create: { width, height: 640, channels: 3, background: "#222" } })
  .composite(tiles.map((b, i) => ({ input: b, left: metas.slice(0, i).reduce((a, m) => a + m.width + 10, 0), top: 0 })))
  .png()
  .toFile(`out/check/${id}.png`);
console.log(`out/check/${id}.png (${dur.toFixed(1)} s)`);
