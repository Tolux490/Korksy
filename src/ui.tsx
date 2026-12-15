import React from "react";
import { AbsoluteFill, Freeze, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, DISPLAY, FPS, SAFE } from "./theme";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Jasne tło jak sekcja hero na stronie: miętowy gradient u góry, kość słoniowa niżej. */
export const Backdrop: React.FC = () => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(120% 55% at 20% 0%, #d6f3e2 0%, rgba(214,243,226,0) 70%), radial-gradient(90% 40% at 100% 100%, #eef6c9 0%, rgba(238,246,201,0) 70%), ${C.ivory}`,
    }}
  />
);

/**
 * Fragment nagrania z public/footage. Odcinek [from, to] w sekundach rozciąga się (0,6–1,8×) na `dur` klatek;
 * gdy i tak jest krótszy, ostatnia klatka stoi.
 */
export const Clip: React.FC<{ src: string; from: number; to: number; dur: number }> = ({ src, from, to, dur }) => {
  const frame = useCurrentFrame();
  const seg = (to - from) * FPS;
  const rate = clamp(seg / dur, 0.6, 1.8);
  const playFrames = Math.max(1, Math.floor(seg / rate) - 1);
  return (
    <Freeze frame={playFrames - 1} active={frame >= playFrames}>
      <OffthreadVideo
        src={staticFile(`footage/${src}.webm`)}
        trimBefore={Math.round(from * FPS)}
        playbackRate={rate}
        muted
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
      />
    </Freeze>
  );
};

/** Telefon: ekran w proporcjach nagrań (390×844), cienka ramka, zaokrąglenia jak w iPhonie. */
export const Phone: React.FC<{ width: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ width, children, style }) => {
  const bezel = Math.round(width * 0.03);
  const screenH = Math.round((width * 844) / 390);
  return (
    <div
      style={{
        position: "absolute",
        width: width + bezel * 2,
        height: screenH + bezel * 2,
        padding: bezel,
        borderRadius: width * 0.13,
        background: "#0f1512",
        boxShadow: "0 40px 90px rgba(4,55,38,0.28), 0 10px 24px rgba(4,55,38,0.18), inset 0 0 0 2px #2b332f",
        ...style,
      }}
    >
      <div style={{ width, height: screenH, borderRadius: width * 0.11, overflow: "hidden", position: "relative", background: C.ivory }}>
        {children}
      </div>
    </div>
  );
};

/** Laptop: ekran 16:10 jak nagrania z komputera (1440×900) i podstawa. */
export const Laptop: React.FC<{ width: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ width, children, style }) => {
  const bezel = Math.round(width * 0.022);
  const screenH = Math.round((width * 900) / 1440);
  const outerW = width + bezel * 2;
  return (
    <div style={{ position: "absolute", width: outerW, ...style }}>
      <div
        style={{
          width: outerW,
          height: screenH + bezel * 2 + 8,
          padding: bezel,
          paddingTop: bezel + 8,
          borderRadius: "28px 28px 6px 6px",
          background: "#0f1512",
          boxShadow: "0 30px 70px rgba(4,55,38,0.22), inset 0 0 0 2px #2b332f",
        }}
      >
        <div style={{ width, height: screenH, overflow: "hidden", borderRadius: 6, background: C.ivory }}>{children}</div>
      </div>
      <div
        style={{
          width: outerW * 1.14,
          marginLeft: -outerW * 0.07,
          height: 30,
          borderRadius: "0 0 26px 26px",
          background: "linear-gradient(#d9dedb, #aeb6b2)",
          boxShadow: "0 18px 30px rgba(4,55,38,0.18)",
        }}
      >
        <div style={{ width: outerW * 0.16, height: 10, margin: "0 auto", borderRadius: "0 0 10px 10px", background: "#9aa39e" }} />
      </div>
    </div>
  );
};

/**
 * Napis sceny: Funnel Display, linie wchodzą kolejno od dołu, słowa w *gwiazdkach* dostają limonkowy zakreślacz
 * (rysowany od lewej). `delays` = opóźnienie każdej linii w klatkach.
 */
export const Caption: React.FC<{ text: string; delays?: number[]; top?: number; size?: number }> = ({ text, delays = [], top = 250, size = 96 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lines = text.split("\n");
  return (
    <div style={{ position: "absolute", left: SAFE.left, top, width: SAFE.right - SAFE.left }}>
      {lines.map((line, li) => {
        const d = delays[li] ?? li * 4;
        const p = spring({ frame: frame - d, fps, config: { damping: 18, mass: 0.6 } });
        const marker = interpolate(frame - d, [6, 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const parts = line.split("*");
        return (
          <div
            key={li}
            style={{
              fontFamily: DISPLAY,
              fontWeight: 600,
              fontSize: size,
              lineHeight: 1.08,
              letterSpacing: "-0.025em",
              color: C.ink,
              opacity: p,
              transform: `translateY(${(1 - p) * 40}px)`,
              whiteSpace: "nowrap",
            }}
          >
            {parts.map((t, i) =>
              i % 2 === 1 ? (
                <span
                  key={i}
                  style={{
                    backgroundImage: `linear-gradient(${C.lime}, ${C.lime})`,
                    backgroundRepeat: "no-repeat",
                    backgroundSize: `${marker * 100}% 0.46em`,
                    backgroundPosition: "0 86%",
                    padding: "0 0.06em",
                    margin: "0 -0.06em",
                  }}
                >
                  {t}
                </span>
              ) : (
                <span key={i}>{t}</span>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
};

/** Wejście elementu: sprężyna od `dy` w dół, z przezroczystości. */
export function useEnter(delay = 0, dy = 80) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 16, mass: 0.8 } });
  return { opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * dy}px) scale(${0.96 + 0.04 * p})` };
}
