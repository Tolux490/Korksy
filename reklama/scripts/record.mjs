// Nagrywa ujęcia do reklamy z prawdziwej strony (lokalny serwer korki na http://localhost:3000).
//
//   node scripts/record.mjs            → wszystkie ujęcia do public/footage/*.webm
//   node scripts/record.mjs m-szukaj   → tylko wybrane ujęcia
//
// Telefon: 390×844 przy 3× (ostre 1170×2532). Komputer: 1440×900 przy 1,5× (2160×1350).
// Sam deviceScaleFactor kontekstu nie wystarcza: zrzuty ekranu (screencast) wychodzą wtedy w 1×.
// Dlatego każde ujęcie ma własną przeglądarkę z --force-device-scale-factor.
// Zalogowane ujęcia używają kont pokazowych (rodzic@ / korepetytor@korkuj.test) przez jednorazowy link
// z panelu Supabase (bez wpisywania haseł). Niczego nie wysyła: nie rezerwuje, nie wysyła wiadomości.
// Playwright i jego Chromium/ffmpeg są wzięte z projektu Tutova, nic nowego się nie pobiera.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const KORKI = "C:/Users/antol/Desktop/korki";
const TUTOVA = "C:/Users/antol/Desktop/tutova-claude-code/tutova-claude-code";
const { chromium } = createRequire(`${TUTOVA}/package.json`)("@playwright/test");
const { createClient } = createRequire(`${KORKI}/package.json`)("@supabase/supabase-js");

const BASE = "http://localhost:3000";
const OUT = path.resolve("public/footage");
const TMP = path.resolve("out/frames");
const FPS = 30;

const env = Object.fromEntries(
  readFileSync(`${KORKI}/.env.local`, "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 };

// ---------------------------------------------------------------- ujęcia

const CLIPS = {
  // Strona główna na telefonie: wpisanie przedmiotu, miasto, Szukaj, lista wyników.
  "m-szukaj": {
    device: PHONE,
    start: "/",
    async run(s) {
      await s.wait(700);
      const input = s.page.getByPlaceholder("Czego chcesz się nauczyć?");
      await s.tap(input);
      await input.pressSequentially("matematyka", { delay: 85 });
      await s.wait(350);
      const city = s.page.getByRole("combobox").first();
      await s.tap(city, { click: false });
      await city.selectOption("warszawa");
      await s.wait(500);
      await s.tap(s.page.getByRole("button", { name: "Szukaj" }).first());
      await s.page.waitForURL(/\/szukaj/);
      await s.settle();
      await s.wait(900);
      await s.scroll(760, 2600);
      await s.wait(900);
    },
  },
  // Profil korepetytorki na telefonie: przewinięcie do terminów, wybór godziny, ekran rezerwacji.
  "m-profil": {
    device: PHONE,
    login: "rodzic@korkuj.test",
    start: "/korepetytor/ewa-m",
    async run(s) {
      await s.wait(900);
      await s.scroll(520, 1600);
      await s.wait(500);
      await s.scrollTo("#terminy", 1800);
      await s.wait(600);
      await s.tap(s.page.locator("#terminy button[aria-pressed]").nth(2));
      await s.wait(900);
      await s.tap(s.page.getByRole("link", { name: "Zarezerwuj ten termin" }));
      await s.page.waitForURL(/\/rezerwacja\//);
      await s.settle();
      await s.wait(1200);
      await s.scroll(380, 1600);
      await s.wait(1000);
    },
  },
  // Czat z korepetytorką na telefonie (pisze, ale nie wysyła).
  "m-czat": {
    device: PHONE,
    login: "rodzic@korkuj.test",
    start: "/wiadomosci",
    async run(s) {
      await s.wait(800);
      await s.tap(s.page.locator('a[href^="/wiadomosci/"]', { hasText: "Ewa M." }).first());
      await s.page.waitForURL(/\/wiadomosci\/.+/);
      await s.settle();
      await s.wait(900);
      const box = s.page.locator("textarea").first();
      await s.tap(box);
      await box.pressSequentially("Dzień dobry, czy w czwartek możemy powtórzyć ułamki?", { delay: 55 });
      await s.wait(1400);
    },
  },
  // Wyszukiwarka na komputerze: filtr terminu, przewijanie listy.
  "d-szukaj": {
    device: DESKTOP,
    start: "/szukaj?przedmiot=matematyka",
    async run(s) {
      await s.cursorTo(720, 450, 0);
      await s.wait(700);
      await s.click(s.page.getByRole("button", { name: "Termin" }));
      await s.wait(1500);
      await s.page.keyboard.press("Escape");
      await s.wait(400);
      await s.cursorOn(s.page.locator("main li").first());
      await s.wait(600);
      await s.scroll(520, 2200);
      await s.wait(800);
    },
  },
  // Profil na komputerze: terminy obok ceny, wybór godziny.
  "d-profil": {
    device: DESKTOP,
    login: "rodzic@korkuj.test",
    start: "/korepetytor/ewa-m",
    async run(s) {
      await s.cursorTo(900, 420, 0);
      await s.wait(900);
      await s.scrollTo("#terminy", 2000);
      await s.wait(500);
      await s.click(s.page.locator("#terminy button[aria-pressed]").nth(3));
      await s.wait(700);
      await s.cursorOn(s.page.getByRole("link", { name: "Zarezerwuj ten termin" }));
      await s.wait(1400);
    },
  },
  // Kalendarz korepetytorki na komputerze.
  "d-kalendarz": {
    device: DESKTOP,
    login: "korepetytor@korkuj.test",
    start: "/tutor/kalendarz",
    async run(s) {
      await s.cursorTo(800, 380, 0);
      await s.wait(1400);
      await s.scroll(320, 1800);
      await s.wait(1200);
    },
  },
};

// ---------------------------------------------------------------- narzędzia

/** Ukrywa znaczek Next.js i dodaje widoczny kursor (komputer) oraz ślad stuknięcia (telefon). */
const OVERLAY = () => {
  const add = () => {
    const style = document.createElement("style");
    style.textContent = `
      nextjs-portal{display:none!important}
      #__cur{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transform:translate(-3px,-2px);transition:transform .08s}
      #__cur.down{transform:translate(-3px,-2px) scale(.86)}
      .__tap{position:fixed;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(11,31,23,.18);border:2px solid rgba(255,255,255,.9);
        box-shadow:0 4px 14px rgba(0,0,0,.18);z-index:2147483647;pointer-events:none;animation:__tap .55s ease-out forwards}
      @keyframes __tap{0%{transform:scale(.5);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(1.35);opacity:0}}`;
    document.head.appendChild(style);
    if (!matchMedia("(pointer: coarse)").matches) {
      const cur = document.createElement("div");
      cur.id = "__cur";
      cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2.5 19.5 13l-7 1.2-3.6 6.3z" fill="#0b1f17" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      document.body.appendChild(cur);
      addEventListener("mousemove", (e) => (cur.style.left = e.clientX + "px", cur.style.top = e.clientY + "px"), true);
      addEventListener("mousedown", () => cur.classList.add("down"), true);
      addEventListener("mouseup", () => cur.classList.remove("down"), true);
    }
    window.__tap = (x, y) => {
      const d = document.createElement("div");
      d.className = "__tap";
      d.style.left = x + "px";
      d.style.top = y + "px";
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 700);
    };
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add);
  else add();
};

function findFfmpeg() {
  const root = path.join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
  const dir = readdirSync(root).filter((d) => d.startsWith("ffmpeg")).sort().reverse()[0];
  if (!dir) throw new Error("Brak ffmpeg Playwrighta w " + root);
  return path.join(root, dir, readdirSync(path.join(root, dir)).find((f) => f.startsWith("ffmpeg")));
}

async function loginUrl(email, next) {
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw new Error(`Link logowania dla ${email}: ${error.message}`);
  return `${BASE}/auth/confirm?type=magiclink&token_hash=${data.properties.hashed_token}&next=${encodeURIComponent(next)}`;
}

async function startCapture(page, dir, device) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const file = path.join(dir, `${String(frames.length).padStart(6, "0")}.jpg`);
    writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, t: metadata.timestamp ?? Date.now() / 1000 });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  const { width, height } = device.viewport;
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 94,
    maxWidth: Math.round(width * device.deviceScaleFactor),
    maxHeight: Math.round(height * device.deviceScaleFactor),
    everyNthFrame: 1,
  });
  const t0 = Date.now() / 1000;
  return async () => {
    const tEnd = Date.now() / 1000;
    await cdp.send("Page.stopScreencast").catch(() => {});
    return { frames, t0, tEnd };
  };
}

async function encode({ frames, t0, tEnd }, out) {
  if (!frames.length) throw new Error("Nie nagrała się żadna klatka.");
  const total = Math.round((tEnd - t0) * FPS);
  const proc = spawn(findFfmpeg(), [
    "-y", "-loglevel", "error",
    "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "pipe:0",
    "-c:v", "libvpx-vp9", "-crf", "18", "-b:v", "0", "-deadline", "good", "-cpu-used", "4", "-row-mt", "1",
    "-pix_fmt", "yuv420p", out,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const exited = once(proc, "exit");
  let cache = { i: -1, buf: null };
  for (let f = 0; f < total; f++) {
    const t = t0 + f / FPS;
    let lo = 0;
    let hi = frames.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (frames[mid].t <= t) lo = mid;
      else hi = mid - 1;
    }
    if (cache.i !== lo) cache = { i: lo, buf: readFileSync(frames[lo].file) };
    if (!proc.stdin.write(cache.buf)) await once(proc.stdin, "drain");
  }
  proc.stdin.end();
  const [code] = await exited;
  if (code !== 0) throw new Error(`ffmpeg zakończył się kodem ${code}`);
  return total / FPS;
}

function studio(page) {
  const s = {
    page,
    wait: (ms) => page.waitForTimeout(ms),
    async settle() {
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(250);
    },
    /** Telefon: ślad stuknięcia, potem stuknięcie. */
    async tap(locator, { click = true } = {}) {
      await locator.scrollIntoViewIfNeeded();
      const b = await locator.boundingBox();
      if (b) await page.evaluate(([x, y]) => window.__tap?.(x, y), [b.x + b.width / 2, b.y + b.height / 2]);
      await page.waitForTimeout(220);
      if (click) await locator.click();
    },
    /** Komputer: kursor płynnie do punktu. */
    async cursorTo(x, y, ms = 650) {
      const steps = Math.max(1, Math.round(ms / 16));
      await page.mouse.move(x, y, { steps });
    },
    async cursorOn(locator, ms = 650) {
      await locator.scrollIntoViewIfNeeded();
      const b = await locator.boundingBox();
      if (b) await s.cursorTo(b.x + b.width / 2, b.y + b.height / 2, ms);
    },
    async click(locator) {
      await s.cursorOn(locator);
      await page.waitForTimeout(150);
      await page.mouse.down();
      await page.waitForTimeout(90);
      await page.mouse.up();
    },
    /** Płynne przewinięcie o `dy` pikseli w `ms`. */
    async scroll(dy, ms) {
      await page.evaluate(
        ([dy, ms]) =>
          new Promise((done) => {
            const y0 = scrollY;
            const t0 = performance.now();
            const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
            const step = (now) => {
              const p = Math.min(1, (now - t0) / ms);
              scrollTo(0, y0 + dy * ease(p));
              if (p < 1) requestAnimationFrame(step);
              else done();
            };
            requestAnimationFrame(step);
          }),
        [dy, ms],
      );
    },
    async scrollTo(selector, ms) {
      const dy = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        return el ? el.getBoundingClientRect().top - 90 : 0;
      }, selector);
      await s.scroll(dy, ms);
    },
  };
  return s;
}

// ---------------------------------------------------------------- start

const only = process.argv.slice(2);
const ids = only.length ? only : Object.keys(CLIPS);
mkdirSync(OUT, { recursive: true });

try {
  for (const id of ids) {
    const clip = CLIPS[id];
    if (!clip) throw new Error(`Nie ma ujęcia ${id}. Są: ${Object.keys(CLIPS).join(", ")}`);
    const browser = await chromium.launch({ args: [`--force-device-scale-factor=${clip.device.deviceScaleFactor}`] });
    const context = await browser.newContext({ ...clip.device, locale: "pl-PL", timezoneId: "Europe/Warsaw", colorScheme: "light" });
    await context.addInitScript(OVERLAY);
    const page = await context.newPage();
    if (clip.login) {
      await page.goto(await loginUrl(clip.login, clip.start));
      await page.waitForURL((u) => !u.pathname.startsWith("/auth/"), { timeout: 30000 });
    }
    await page.goto(BASE + clip.start);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(800);
    const stop = await startCapture(page, path.join(TMP, id), clip.device);
    await page.waitForTimeout(300);
    try {
      await clip.run(studio(page));
    } finally {
      const rec = await stop();
      const sec = await encode(rec, path.join(OUT, `${id}.webm`));
      console.log(`${id}: ${sec.toFixed(1)} s, ${rec.frames.length} klatek z przeglądarki`);
      await context.close();
      await browser.close();
    }
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
