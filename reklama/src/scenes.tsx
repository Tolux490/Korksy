import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, DISPLAY, SAFE, SANS, W } from "./theme";
import { Caption, Clip, Laptop, Phone, useEnter } from "./ui";

type SceneProps = { dur: number; caption: string };

/** Duży telefon w scenach 2–4 i 6: zawsze w tym samym miejscu, żeby cięcia wyglądały jak przejścia w aplikacji. */
const BIG_PHONE = { width: 600, top: 560 };
const bigPhoneLeft = (W - BIG_PHONE.width * 1.06) / 2;

const BigPhone: React.FC<{ enter: boolean; children: React.ReactNode }> = ({ enter, children }) => {
  const anim = useEnter(0, 140);
  return (
    <Phone width={BIG_PHONE.width} style={{ left: bigPhoneLeft, top: BIG_PHONE.top, ...(enter ? anim : {}) }}>
      {children}
    </Phone>
  );
};

// ---------------------------------------------------------------- 1. hook

const CALLS = [
  { name: "Pani Ania", sub: "matematyka · 16:02", status: "Nie odbiera" },
  { name: "Korki Mokotów", sub: "matematyka · 16:09", status: "Brak miejsc" },
  { name: "Pan Robert", sub: "matematyka · 16:15", status: "Odezwę się" },
  { name: "Pani Ola", sub: "matematyka · 16:21", status: "Nie odbiera" },
  { name: "Pan Marek", sub: "matematyka · 16:30", status: "Brak miejsc" },
];

const MissedCall: React.FC = () => (
  <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke={C.red} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
    <path d="m16 2 6 6M22 2l-6 6" />
  </svg>
);

export const Hook: React.FC<SceneProps> = ({ caption, dur }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Druga linia napisu razem z „Zero wolnych terminów” w głosie; pierwsza widoczna od pierwszej klatki.
  const second = Math.round(dur * 0.42);
  const dim = interpolate(frame, [second, second + 10], [1, 0.55], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Caption text={caption} delays={[-14, second]} />
      <div
        style={{
          position: "absolute",
          left: SAFE.left,
          top: 560,
          width: SAFE.right - SAFE.left,
          background: "#fff",
          borderRadius: 44,
          padding: "14px 34px",
          boxShadow: "0 30px 70px rgba(4,55,38,0.14), 0 0 0 2px rgba(11,31,23,0.05)",
        }}
      >
        {CALLS.map((c, i) => {
          const p = spring({ frame: frame - (i * 4 - 16), fps, config: { damping: 15, mass: 0.6 } });
          return (
            <div
              key={c.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 26,
                height: 168,
                borderTop: i ? `2px solid ${C.line}` : "none",
                opacity: Math.min(1, p * 1.5) * dim,
                transform: `translateX(${(1 - p) * -60}px)`,
              }}
            >
              <div style={{ width: 96, height: 96, borderRadius: 48, background: C.redSoft, display: "grid", placeItems: "center", flex: "none" }}>
                <MissedCall />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 46, color: C.ink }}>{c.name}</div>
                <div style={{ fontFamily: SANS, fontSize: 32, color: C.muted, marginTop: 4 }}>{c.sub}</div>
              </div>
              <div
                style={{
                  fontFamily: SANS,
                  fontWeight: 600,
                  fontSize: 33,
                  color: C.red,
                  background: C.redSoft,
                  borderRadius: 999,
                  padding: "10px 22px",
                  whiteSpace: "nowrap",
                }}
              >
                {c.status}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 2–4. telefon

export const Search: React.FC<SceneProps> = ({ caption, dur }) => (
  <AbsoluteFill>
    <Caption text={caption} />
    <BigPhone enter>
      <Clip src="m-szukaj" from={0.8} to={4.3} dur={dur} />
    </BigPhone>
  </AbsoluteFill>
);

export const Results: React.FC<SceneProps> = ({ caption, dur }) => (
  <AbsoluteFill>
    <Caption text={caption} />
    <BigPhone enter={false}>
      <Clip src="m-szukaj" from={5.4} to={8.45} dur={dur} />
    </BigPhone>
  </AbsoluteFill>
);

export const Profile: React.FC<SceneProps> = ({ caption, dur }) => (
  <AbsoluteFill>
    <Caption text={caption} />
    <BigPhone enter={false}>
      <Clip src="m-profil" from={4.6} to={10.6} dur={dur} />
    </BigPhone>
  </AbsoluteFill>
);

// ---------------------------------------------------------------- 5. telefon i komputer

export const Devices: React.FC<SceneProps> = ({ caption, dur }) => {
  const laptop = useEnter(0, 120);
  const phone = useEnter(6, 160);
  return (
    <AbsoluteFill>
      <Caption text={caption} />
      <Laptop width={880} style={{ left: 60, top: 640, ...laptop }}>
        <Clip src="d-szukaj" from={2.6} to={7.2} dur={dur} />
      </Laptop>
      <Phone width={290} style={{ left: 700, top: 930, ...phone }}>
        <Clip src="m-profil" from={0} to={4.4} dur={dur} />
      </Phone>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 6. czat i przypomnienie

const Notification: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - at, fps, config: { damping: 14, mass: 0.7 } });
  if (frame < at) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 150,
        top: 610,
        width: SAFE.right - 150,
        display: "flex",
        gap: 26,
        alignItems: "center",
        padding: "26px 30px",
        borderRadius: 40,
        background: "rgba(255,255,255,0.96)",
        boxShadow: "0 30px 80px rgba(4,55,38,0.30), 0 0 0 2px rgba(11,31,23,0.05)",
        opacity: Math.min(1, p * 1.5),
        transform: `translateY(${(1 - p) * -180}px) scale(${0.92 + 0.08 * p})`,
      }}
    >
      <Img src={staticFile("logo/korksy-ikona-aplikacji.png")} style={{ width: 96, height: 96, borderRadius: 22, flex: "none" }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: SANS, fontSize: 27, color: C.muted }}>
          <span style={{ fontWeight: 600, letterSpacing: "0.02em" }}>KORKSY</span>
          <span>teraz</span>
        </div>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 38, color: C.ink, marginTop: 4 }}>Jutro 17:00: matematyka</div>
        <div style={{ fontFamily: SANS, fontSize: 31, color: C.muted, marginTop: 2 }}>Lekcja z Ewą M.</div>
      </div>
    </div>
  );
};

export const Chat: React.FC<SceneProps> = ({ caption, dur }) => (
  <AbsoluteFill>
    <Caption text={caption} />
    <BigPhone enter>
      <Clip src="m-czat" from={3.0} to={7.45} dur={dur} />
    </BigPhone>
    {/* „a o lekcji przypomnimy Ci sami” zaczyna się mniej więcej w połowie zdania */}
    <Notification at={Math.round(dur * 0.5)} />
  </AbsoluteFill>
);

// ---------------------------------------------------------------- 7. plansza końcowa

export const End: React.FC<SceneProps & { cta: string }> = ({ dur, cta }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const bg = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  const logo = spring({ frame: frame - 2, fps, config: { damping: 14, mass: 0.7 } });
  // „Korksy.” w głosie, krótka pauza, potem hasło.
  const sloganAt = Math.round(Math.min(dur * 0.3, 22));
  const slogan = spring({ frame: frame - sloganAt, fps, config: { damping: 18, mass: 0.6 } });
  const ctaP = spring({ frame: frame - sloganAt - 12, fps, config: { damping: 13, mass: 0.6 } });
  return (
    <AbsoluteFill>
      <AbsoluteFill
        style={{
          opacity: bg,
          background: `radial-gradient(90% 50% at 50% 30%, ${C.green} 0%, ${C.deep} 75%)`,
        }}
      />
      <div style={{ position: "absolute", left: 0, right: 0, top: 560, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <Img
          src={staticFile("logo/korksy-logo-na-ciemne-tlo.png")}
          style={{ width: 700, opacity: logo, transform: `scale(${0.85 + 0.15 * logo})` }}
        />
        <div
          style={{
            marginTop: 70,
            fontFamily: DISPLAY,
            fontWeight: 600,
            fontSize: 84,
            lineHeight: 1.1,
            letterSpacing: "-0.02em",
            color: "#fff",
            textAlign: "center",
            opacity: slogan,
            transform: `translateY(${(1 - slogan) * 30}px)`,
          }}
        >
          Korepetytor
          <br />z <span style={{ color: C.lime }}>wolnym terminem</span>
        </div>
        <div
          style={{
            marginTop: 70,
            fontFamily: DISPLAY,
            fontWeight: 600,
            fontSize: 64,
            color: C.deep,
            background: C.lime,
            borderRadius: 999,
            padding: "18px 56px",
            opacity: ctaP,
            transform: `scale(${0.8 + 0.2 * ctaP})`,
          }}
        >
          {cta}
        </div>
      </div>
    </AbsoluteFill>
  );
};
