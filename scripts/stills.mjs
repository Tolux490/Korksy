// Klatki kontrolne bez renderu całości: node scripts/stills.mjs 0 60 140 ...  → out/stills/f<N>.png + arkusz out/stills/sheet.jpg
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const sharp = createRequire("C:/Users/antol/Desktop/korki/package.json")("sharp");
const frames = process.argv.slice(2).map(Number);
mkdirSync("out/stills", { recursive: true });
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") });
const port = 3210; // 3000 zajmuje serwer korki
const composition = await selectComposition({ serveUrl, id: process.env.COMP ?? "korksy-9x16", port });
console.log(`długość: ${composition.durationInFrames} kl. (${(composition.durationInFrames / 30).toFixed(1)} s), głos:`, JSON.stringify(composition.props.vo));
const files = [];
for (const f of frames) {
  const output = `out/stills/f${f}.png`;
  await renderStill({ serveUrl, composition, frame: f, output, port });
  files.push(output);
}
const tw = 360, th = 640;
const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(tw, th).toBuffer(), left: i * (tw + 8), top: 0 })));
await sharp({ create: { width: files.length * (tw + 8), height: th, channels: 3, background: "#222" } }).composite(tiles).jpeg({ quality: 85 }).toFile("out/stills/sheet.jpg");
console.log("out/stills/sheet.jpg");
