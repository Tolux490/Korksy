// Arkusz klatek co `krok` s z czasem na każdej (out/sheets/<id>.jpg). node scripts/grid.mjs m-szukaj [krok=0.5] [kolumny]
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
const sharp = createRequire("C:/Users/antol/Desktop/korki/package.json")("sharp");
const [id, stepArg = "0.5", colsArg] = process.argv.slice(2);
const step = Number(stepArg);
const phone = id.startsWith("m-");
const tw = phone ? 220 : 470;
const cols = Number(colsArg ?? (phone ? 9 : 5));
const dir = `out/sheets/${id}`;
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
execFileSync("npx.cmd", ["remotion", "ffmpeg", "-loglevel", "error", "-y", "-i", `public/footage/${id}.webm`, "-vf", `scale=${tw}:-2`, "-r", String(1 / step), `${dir}/%04d.png`], { shell: true });
const files = readdirSync(dir).filter((f) => f.endsWith(".png")).sort();
const meta = await sharp(`${dir}/${files[0]}`).metadata();
const th = meta.height;
const rows = Math.ceil(files.length / cols);
const tiles = await Promise.all(files.map(async (f, i) => {
  const label = Buffer.from(`<svg width="${tw}" height="30"><rect width="70" height="30" fill="#c00"/><text x="6" y="22" font-size="20" font-family="Arial" fill="#fff">${(i * step).toFixed(1)}</text></svg>`);
  const buf = await sharp(`${dir}/${f}`).composite([{ input: label, left: 0, top: 0 }]).png().toBuffer();
  return { input: buf, left: (i % cols) * (tw + 6), top: Math.floor(i / cols) * (th + 6) };
}));
await sharp({ create: { width: cols * (tw + 6), height: rows * (th + 6), channels: 3, background: "#222" } }).composite(tiles).jpeg({ quality: 80 }).toFile(`out/sheets/${id}.jpg`);
rmSync(dir, { recursive: true, force: true });
console.log(`out/sheets/${id}.jpg: ${files.length} klatek`);
