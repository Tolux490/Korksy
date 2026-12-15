/**
 * Korksy v2: wersja „reklamowa” pod FB/IG/TikTok. Względem v1:
 *  - jeden energiczny lektor (Oscar; zmiana w words.ts → VOICE), muzyka z dropem na wejściu produktu, efekty dźwiękowe na cięciach i kliknięciach;
 *  - nagrania strony na cały ekran z najazdami kamery zamiast małego telefonu na jasnym tle;
 *  - napisy słowo po słowie (aktywne słowo limonkowe) + naklejka z hasłem sceny u góry;
 *  - hak w 1. sekundzie: pięć nieodebranych połączeń i pieczątka „BRAK TERMINÓW”.
 * Czasy: src/v2/words.ts. Tekst nie wchodzi w dolne 20% ani w prawe 15% kadru (SAFE).
 */
import React from "react";
import {
  AbsoluteFill,
  Easing,
  Freeze,
  Html5Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import "../fonts";
import { C, DISPLAY, FPS, SAFE, SANS } from "../theme";
import { BEAT, CHUNKS, CUT, MUSIC_DELAY, TOTAL_SEC, VOICE_FILE, WORDS } from "./words";

export type Ad2Props = {
  /** Adres pod przyciskiem na końcu. Pokazywać dopiero po kupnie domeny. */
  cta: string;
};

export const AD2_FRAMES = Math.round(TOTAL_SEC * FPS);
const f = (sec: number) => Math.round(sec * FPS);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = Easing.bezier(0.45, 0, 0.2, 1);

// ======================================================================= dźwięk

type Sfx = { at: number; file: string; volume: number };
const SFX: Sfx[] = [
  // wpadające połączenia
  ...[0, 0.3, 0.66, 1.02, 1.38].map((at) => ({ at, file: "pop", volume: 0.45 })),
  { at: BEAT.stamp, file: "stamp", volume: 0.85 },
  // cięcia
  ...[CUT.search, CUT.book, CUT.reviews, CUT.chat, CUT.end].map((c) => ({ at: c - 0.18, file: "whoosh", volume: 0.4 })),
  // kliknięcia w nagraniu profilu (godzina 16:00, „Zarezerwuj ten termin”)
  { at: CUT.search + 1.05, file: "tap", volume: 0.5 }, // „Szukaj”
  { at: CUT.book + 0.7, file: "tap", volume: 0.7 },
  { at: CUT.book + 1.75, file: "tap", volume: 0.7 },
  { at: BEAT.badge, file: "pop", volume: 0.45 },
  { at: BEAT.notify, file: "ding", volume: 0.55 },
  { at: BEAT.logo, file: "pop", volume: 0.5 },
  { at: BEAT.tap, file: "tap", volume: 0.6 },
];

/** Muzyka: przyciszona pod mową, głośniej w przerwach i na końcu, wyciszenie w ostatnich 0,6 s. */
function musicVolume(frame: number) {
  const t = frame / FPS + MUSIC_DELAY; // czas reklamy (frame liczony od startu muzyki)
  let speech = 0;
  for (const [, a, b] of WORDS) {
    const near = interpolate(t, [a - 0.25, a, b, b + 0.35], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    speech = Math.max(speech, near);
  }
  const base = t > Math.min(20.8, WORDS[WORDS.length - 1][2]) ? 0.55 : 0.3;
  const v = base - (base - 0.16) * speech;
  const out = interpolate(t, [TOTAL_SEC - 0.6, TOTAL_SEC], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return v * out;
}

const Sound: React.FC = () => (
  <>
    <Html5Audio src={staticFile(VOICE_FILE)} />
    <Sequence from={f(MUSIC_DELAY)} layout="none" name="muzyka">
      <Html5Audio src={staticFile("v2/muzyka.mp3")} volume={musicVolume} />
    </Sequence>
    {SFX.map((s, i) => (
      <Sequence key={i} from={Math.max(0, f(s.at))} layout="none" name={`sfx ${s.file}`}>
        <Html5Audio src={staticFile(`sfx/${s.file}.mp3`)} volume={s.volume} />
      </Sequence>
    ))}
  </>
);

// ======================================================================= nagrania na cały ekran

/** Nagrania z telefonu: 1170×2532. Na szerokość kadru dają 1080×2337. */
const SHOT_H = (1080 * 2532) / 1170;

/** Klatka kluczowa kamery: [sekunda w scenie, x, y, zoom]; (x, y) = punkt nagrania (0–1) w środku kadru.
 * x = 0 trzyma lewą krawędź: przy zbliżeniu ucina się prawa strona, którą i tak zasłaniają przyciski Reels/TikToka. */
type Key = [number, number, number, number];

function camAt(t: number, keys: Key[]) {
  const ts = keys.map((k) => k[0]);
  const at = (i: 1 | 2 | 3) => (keys.length === 1 ? keys[0][i] : interpolate(t, ts, keys.map((k) => k[i]), { easing: ease, extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return { x: at(1), y: at(2), s: at(3) };
}

/** Odcinek nagrania: `from`–`to` (sekundy w pliku) odegrany w `sec` sekund; `to === from` = stopklatka. */
type Seg = { src: string; from: number; to: number; sec: number };

const SegVideo: React.FC<{ seg: Seg }> = ({ seg }) => {
  const frame = useCurrentFrame();
  const still = seg.to <= seg.from;
  const rate = still ? 1 : (seg.to - seg.from) / seg.sec;
  const play = still ? 1 : Math.max(1, Math.floor(((seg.to - seg.from) * FPS) / rate) - 1);
  return (
    <Freeze frame={still ? 0 : play - 1} active={still || frame >= play}>
      <OffthreadVideo
        src={staticFile(`footage/${seg.src}.webm`)}
        trimBefore={Math.round(seg.from * FPS)}
        playbackRate={rate}
        muted
        style={{ width: "100%", height: "100%", display: "block" }}
      />
    </Freeze>
  );
};

const Shot: React.FC<{ segs: Seg[]; cam: Key[] }> = ({ segs, cam }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { x, y, s } = camAt(frame / fps, cam);
  // „punch-in” przy wejściu sceny
  const punch = 1 + 0.08 * (1 - spring({ frame, fps, config: { damping: 20, mass: 0.5 } }));
  const w = 1080 * s * punch;
  const h = SHOT_H * s * punch;
  const left = clamp(540 - x * w, 1080 - w, 0);
  const top = clamp(960 - y * h, 1920 - h, 0);
  let from = 0;
  return (
    <AbsoluteFill style={{ background: C.ivory, overflow: "hidden" }}>
      <div style={{ position: "absolute", left, top, width: w, height: h }}>
        {segs.map((seg, i) => {
          const start = from;
          from += f(seg.sec);
          return (
            <Sequence key={i} from={start} durationInFrames={i === segs.length - 1 ? undefined : f(seg.sec)} layout="none">
              <div style={{ position: "absolute", inset: 0 }}>
                <SegVideo seg={seg} />
              </div>
            </Sequence>
          );
        })}
      </div>
      {/* lekkie przyciemnienie góry i dołu pod naklejkę i napisy */}
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(rgba(4,55,38,0.28) 0%, rgba(4,55,38,0) 22%, rgba(4,55,38,0) 58%, rgba(4,55,38,0.32) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};

// ======================================================================= tekst

/** Naklejka z hasłem sceny (u góry, limonkowa, lekko obrócona). */
const Sticker: React.FC<{ text: string; dark?: boolean; delay?: number }> = ({ text, dark, delay = 3 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 11, mass: 0.6 } });
  return (
    <div style={{ position: "absolute", left: SAFE.left, top: 236, width: SAFE.right - SAFE.left, display: "flex" }}>
      <div
        style={{
          fontFamily: DISPLAY,
          fontWeight: 700,
          fontSize: 82,
          lineHeight: 1.04,
          letterSpacing: "-0.03em",
          color: dark ? "#fff" : C.deep,
          background: dark ? "transparent" : C.lime,
          padding: dark ? 0 : "18px 34px 22px",
          borderRadius: 30,
          whiteSpace: "pre-line",
          boxShadow: dark ? "none" : "0 18px 40px rgba(4,55,38,0.30)",
          transform: `rotate(${dark ? 0 : -2.5}deg) scale(${0.6 + 0.4 * p})`,
          transformOrigin: "0% 50%",
          opacity: Math.min(1, p * 2),
        }}
      >
        {text}
      </div>
    </div>
  );
};

type Chunk = { words: [string, number, number][]; start: number; end: number };
const CHUNK_LIST: Chunk[] = (() => {
  const out: Chunk[] = [];
  let i = 0;
  CHUNKS.forEach((n, ci) => {
    const words = WORDS.slice(i, i + n);
    i += n;
    out.push({ words, start: words[0][1] - 0.06, end: 0 });
    if (ci > 0) out[ci - 1].end = out[ci].start;
  });
  out[out.length - 1].end = TOTAL_SEC;
  return out;
})();

/** Napisy słowo po słowie: grupa 1–4 słów, aktywne słowo limonkowe. Znikają na planszy końcowej. */
const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  if (t >= CUT.end) return null;
  const chunk = CHUNK_LIST.find((c) => t >= c.start && t < c.end);
  if (!chunk) return null;
  // po ostatnim słowie zdania (pauza) napis gaśnie
  const last = chunk.words[chunk.words.length - 1][2];
  if (t > last + 0.3 && chunk.end - last > 0.15) return null;
  const p = spring({ frame: frame - f(chunk.start), fps, config: { damping: 13, mass: 0.45 } });
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE.left,
        width: SAFE.right - SAFE.left,
        top: 1290,
        display: "flex",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          fontFamily: DISPLAY,
          fontWeight: 700,
          fontSize: 74,
          lineHeight: 1.12,
          letterSpacing: "-0.02em",
          textAlign: "center",
          color: "#fff",
          background: "rgba(11,31,23,0.9)",
          borderRadius: 28,
          padding: "14px 30px 18px",
          maxWidth: SAFE.right - SAFE.left,
          transform: `scale(${0.85 + 0.15 * p})`,
          boxShadow: "0 16px 40px rgba(0,0,0,0.25)",
        }}
      >
        {chunk.words.map(([w, a], i) => (
          <span key={i} style={{ color: t >= a - 0.04 ? C.lime : "rgba(255,255,255,0.92)" }}>
            {w}
            {i < chunk.words.length - 1 ? " " : ""}
          </span>
        ))}
      </div>
    </div>
  );
};

// ======================================================================= 1. hak

const CALLS = [
  { name: "Pani Ania", ini: "PA", status: "Nie odbiera" },
  { name: "Korki Mokotów", ini: "KM", status: "Brak miejsc" },
  { name: "Pan Robert", ini: "PR", status: "Odezwę się" },
  { name: "Pani Ola", ini: "PO", status: "Nie odbiera" },
  { name: "Pan Marek", ini: "PM", status: "Brak miejsc" },
];

const MissedCall: React.FC<{ size?: number }> = ({ size = 40 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
    <path d="m16 2 6 6M22 2l-6 6" />
  </svg>
);

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const stampAt = f(BEAT.stamp);
  const stamp = spring({ frame: frame - stampAt, fps, config: { damping: 12, mass: 0.5, stiffness: 260 } });
  const shake = frame >= stampAt && frame < stampAt + 9 ? Math.sin((frame - stampAt) * 2.7) * (9 - (frame - stampAt)) * 2.2 : 0;
  const dim = interpolate(frame, [f(BEAT.stamp - 1), f(BEAT.stamp - 0.4)], [1, 0.5], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: `radial-gradient(110% 70% at 30% 20%, #17402f 0%, ${C.ink} 70%)` }}>
      <AbsoluteFill style={{ transform: `translate(${shake}px, ${shake * 0.6}px)` }}>
        <Sticker text={"Szukasz korepetytora\ndla dziecka?"} dark delay={-6} />
        <div style={{ position: "absolute", left: SAFE.left, top: 480, width: SAFE.right - SAFE.left }}>
          {CALLS.map((c, i) => {
            const at = i === 0 ? -8 : f(i * 0.36 - 0.06); // pierwsze połączenie już w 1. klatce
            const p = spring({ frame: frame - at, fps, config: { damping: 13, mass: 0.5, stiffness: 220 } });
            const fromLeft = i % 2 === 0;
            return (
              <div
                key={c.name}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 24,
                  height: 128,
                  marginBottom: 18,
                  padding: "0 26px",
                  borderRadius: 34,
                  background: "#fff",
                  boxShadow: "0 18px 40px rgba(0,0,0,0.35)",
                  opacity: frame < at ? 0 : dim,
                  transform: `translateX(${(1 - p) * (fromLeft ? -700 : 700)}px) rotate(${(1 - p) * (fromLeft ? -6 : 6)}deg)`,
                }}
              >
                <div style={{ width: 84, height: 84, borderRadius: 42, background: C.red, display: "grid", placeItems: "center", flex: "none" }}>
                  <MissedCall />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 42, color: C.ink }}>{c.name}</div>
                  <div style={{ fontFamily: SANS, fontSize: 30, color: C.muted, marginTop: 2 }}>Nieodebrane · matematyka</div>
                </div>
                <div
                  style={{
                    fontFamily: SANS,
                    fontWeight: 700,
                    fontSize: 30,
                    color: C.red,
                    background: C.redSoft,
                    borderRadius: 999,
                    padding: "8px 20px",
                    whiteSpace: "nowrap",
                  }}
                >
                  {c.status}
                </div>
              </div>
            );
          })}
        </div>
        {frame >= stampAt && (
          <div
            style={{
              position: "absolute",
              left: SAFE.left - 10,
              width: SAFE.right - SAFE.left + 20,
              top: 690,
              display: "flex",
              justifyContent: "center",
              transform: `rotate(-9deg) scale(${2.4 - 1.4 * stamp})`,
              opacity: Math.min(1, stamp * 3),
            }}
          >
            <div
              style={{
                fontFamily: DISPLAY,
                fontWeight: 700,
                fontSize: 112,
                lineHeight: 0.98,
                letterSpacing: "-0.02em",
                textAlign: "center",
                color: "#ef4444",
                border: "12px solid #ef4444",
                borderRadius: 34,
                padding: "18px 40px 26px",
                background: "rgba(255,255,255,0.96)",
                boxShadow: "0 30px 80px rgba(0,0,0,0.45)",
              }}
            >
              BRAK
              <br />
              TERMINÓW
            </div>
          </div>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ======================================================================= 2–5. aplikacja

const Search: React.FC = () => (
  <AbsoluteFill>
    <Shot
      segs={[
        // czasy w pliku (nie z arkuszy out/sheets, które są przesunięte o ok. 0,6 s)
        { src: "m-szukaj", from: 1.3, to: 3.8, sec: 1.1 },
        { src: "m-szukaj", from: 4.75, to: 7.0, sec: 2.35 },
      ]}
      cam={[
        [0, 0, 0.5, 1.25],
        [1.0, 0, 0.52, 1.2],
        [1.2, 0, 0.6, 1.08],
        [3.4, 0, 0.62, 1.18],
      ]}
    />
    <Sticker text={"Wolne terminy\nod razu"} />
  </AbsoluteFill>
);

const Book: React.FC = () => (
  <AbsoluteFill>
    <Shot
      segs={[{ src: "m-profil", from: 5.6, to: 8.35, sec: 2.75 }]}
      cam={[
        [0, 0, 0.42, 1.1],
        [1.3, 0, 0.4, 1.25],
        [2.75, 0, 0.5, 1.2],
      ]}
    />
    <Sticker text={"Rezerwacja\nw minutę"} />
  </AbsoluteFill>
);

const Reviews: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const at = f(BEAT.badge - CUT.reviews);
  const p = spring({ frame: frame - at, fps, config: { damping: 11, mass: 0.55 } });
  return (
    <AbsoluteFill>
      <Shot
        segs={[{ src: "m-profil", from: 8.3, to: 8.3, sec: 2.9 }]}
        cam={[
          [0, 0, 0.7, 1.15],
          [2.9, 0, 0.76, 1.3],
        ]}
      />
      <Sticker text={"Opinie tylko\npo lekcji"} />
      {frame >= at && (
        <div
          style={{
            position: "absolute",
            left: SAFE.left,
            top: 560,
            display: "flex",
            alignItems: "center",
            gap: 20,
            padding: "22px 34px 22px 24px",
            borderRadius: 999,
            background: C.green,
            color: "#fff",
            fontFamily: SANS,
            fontWeight: 700,
            fontSize: 44,
            boxShadow: "0 20px 50px rgba(4,55,38,0.35)",
            transform: `scale(${0.5 + 0.5 * p})`,
            transformOrigin: "0% 50%",
            opacity: Math.min(1, p * 2),
          }}
        >
          <div style={{ width: 62, height: 62, borderRadius: 31, background: C.lime, display: "grid", placeItems: "center" }}>
            <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke={C.deep} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </div>
          Tylko po odbytej lekcji
        </div>
      )}
    </AbsoluteFill>
  );
};

const Notification: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - at, fps, config: { damping: 13, mass: 0.6 } });
  if (frame < at) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE.left - 20,
        top: 560,
        width: SAFE.right - SAFE.left + 40,
        display: "flex",
        gap: 24,
        alignItems: "center",
        padding: "24px 28px",
        borderRadius: 40,
        background: "rgba(255,255,255,0.97)",
        boxShadow: "0 30px 80px rgba(4,55,38,0.38), 0 0 0 2px rgba(11,31,23,0.05)",
        opacity: Math.min(1, p * 1.5),
        transform: `translateY(${(1 - p) * -220}px) scale(${0.9 + 0.1 * p})`,
      }}
    >
      <Img src={staticFile("logo/korksy-ikona-aplikacji.png")} style={{ width: 92, height: 92, borderRadius: 22, flex: "none" }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: SANS, fontSize: 26, color: C.muted }}>
          <span style={{ fontWeight: 700, letterSpacing: "0.04em" }}>KORKSY</span>
          <span>teraz</span>
        </div>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 38, color: C.ink, marginTop: 2 }}>Jutro 17:00: matematyka</div>
        <div style={{ fontFamily: SANS, fontSize: 30, color: C.muted, marginTop: 2 }}>Lekcja z Ewą M.</div>
      </div>
    </div>
  );
};

const Chat: React.FC = () => (
  <AbsoluteFill>
    <Shot
      segs={[{ src: "m-czat", from: 2.95, to: 7.6, sec: 3.9 }]}
      cam={[
        [0, 0, 0.45, 1.12],
        [1.2, 0, 0.55, 1.15],
        [3.9, 0, 0.8, 1.3],
      ]}
    />
    <Sticker text={"Czat\ni przypomnienia"} />
    <Notification at={f(BEAT.notify - CUT.chat)} />
  </AbsoluteFill>
);

// ======================================================================= 6. koniec

const End: React.FC<{ cta: string }> = ({ cta }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logo = spring({ frame: frame - f(BEAT.logo - CUT.end), fps, config: { damping: 10, mass: 0.6 } });
  const slogan = spring({ frame: frame - f(BEAT.slogan - CUT.end), fps, config: { damping: 16, mass: 0.6 } });
  const btn = spring({ frame: frame - f(BEAT.button - CUT.end), fps, config: { damping: 11, mass: 0.6 } });
  const tapAt = f(BEAT.tap - CUT.end);
  const press = frame >= tapAt ? 1 - 0.08 * Math.sin(Math.min(1, (frame - tapAt) / 6) * Math.PI) : 1;
  const pulse = 1 + 0.025 * Math.sin((frame / fps) * Math.PI * 2 * 1.6) * (frame > tapAt + 6 ? 1 : 0);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(90% 55% at 50% 30%, ${C.green} 0%, ${C.deep} 75%)` }}>
      <div style={{ position: "absolute", left: 0, width: SAFE.right + SAFE.left, top: 430, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <Img
          src={staticFile("logo/korksy-logo-na-ciemne-tlo.png")}
          style={{ width: 660, opacity: Math.min(1, logo * 2), transform: `scale(${1.6 - 0.6 * logo})` }}
        />
        <div
          style={{
            marginTop: 64,
            fontFamily: DISPLAY,
            fontWeight: 700,
            fontSize: 80,
            lineHeight: 1.06,
            letterSpacing: "-0.025em",
            color: "#fff",
            textAlign: "center",
            opacity: slogan,
            transform: `translateY(${(1 - slogan) * 40}px)`,
          }}
        >
          Korepetytor
          <br />z <span style={{ color: C.lime }}>wolnym terminem</span>
        </div>
        <div
          style={{
            marginTop: 72,
            display: "flex",
            alignItems: "center",
            gap: 18,
            fontFamily: DISPLAY,
            fontWeight: 700,
            fontSize: 62,
            color: C.deep,
            background: C.lime,
            borderRadius: 999,
            padding: "26px 56px 30px",
            boxShadow: "0 24px 60px rgba(0,0,0,0.35)",
            opacity: Math.min(1, btn * 2),
            transform: `scale(${(0.6 + 0.4 * btn) * press * pulse})`,
          }}
        >
          Znajdź korepetytora
          <svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke={C.deep} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </div>
        {cta && (
          <div
            style={{
              marginTop: 34,
              fontFamily: SANS,
              fontWeight: 600,
              fontSize: 50,
              color: "rgba(255,255,255,0.9)",
              letterSpacing: "0.01em",
              opacity: Math.min(1, btn * 1.5),
            }}
          >
            {cta}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ======================================================================= całość

const SCENES: { id: string; from: number; to: number; el: (cta: string) => React.ReactNode }[] = [
  { id: "hak", from: 0, to: CUT.search, el: () => <Hook /> },
  { id: "wyszukiwanie", from: CUT.search, to: CUT.book, el: () => <Search /> },
  { id: "rezerwacja", from: CUT.book, to: CUT.reviews, el: () => <Book /> },
  { id: "opinie", from: CUT.reviews, to: CUT.chat, el: () => <Reviews /> },
  { id: "czat", from: CUT.chat, to: CUT.end, el: () => <Chat /> },
  { id: "koniec", from: CUT.end, to: TOTAL_SEC, el: (cta) => <End cta={cta} /> },
];

export const Ad2: React.FC<Ad2Props> = ({ cta }) => (
  <AbsoluteFill style={{ background: C.ink }}>
    {SCENES.map((s) => (
      <Sequence key={s.id} from={f(s.from)} durationInFrames={f(s.to) - f(s.from)} premountFor={30} name={s.id}>
        {s.el(cta)}
      </Sequence>
    ))}
    <Captions />
    <Sound />
  </AbsoluteFill>
);
