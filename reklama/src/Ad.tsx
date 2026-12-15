import React from "react";
import { AbsoluteFill, Html5Audio, Sequence, interpolate, staticFile } from "remotion";
import "./fonts";
import { Chat, Devices, End, Hook, Profile, Results, Search } from "./scenes";
import { C, FPS } from "./theme";
import { LEAD, MUSIC_FILE, layout, voFile, type SceneId, type Slot } from "./timing";
import { Backdrop } from "./ui";

export type AdProps = {
  /** Adres na planszy końcowej. Pokazywać dopiero, gdy domena jest kupiona i strona pod nią działa. */
  cta: string;
  /** Długości plików głosu w sekundach (null = brak pliku); wylicza je calculateMetadata w Root.tsx. */
  vo: (number | null)[];
  /** Czy jest podkład public/muzyka.mp3 (sprawdza calculateMetadata). */
  music: boolean;
};

/** Głośność podkładu: pełna, gdy nikt nie mówi; przyciszona pod głosem; wyciszenie na końcu. */
const MUSIC = { full: 0.55, duck: 0.16, ramp: 6, fadeOut: 24 };

function musicVolume(f: number, slots: Slot[], vo: (number | null)[], total: number) {
  let v = MUSIC.full;
  slots.forEach((s, i) => {
    const sec = vo[i];
    if (sec == null) return;
    const a = s.from + LEAD;
    const b = a + Math.ceil(sec * FPS);
    // im bliżej mowy, tym ciszej (rampa przed i po)
    const inSpeech = interpolate(f, [a - MUSIC.ramp, a, b, b + MUSIC.ramp], [0, 1, 1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    v = Math.min(v, MUSIC.full - (MUSIC.full - MUSIC.duck) * inSpeech);
  });
  const fade = interpolate(f, [total - MUSIC.fadeOut, total - 1], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return v * fade;
}

const VIEWS: Record<Exclude<SceneId, "end">, React.FC<{ dur: number; caption: string }>> = {
  hook: Hook,
  search: Search,
  results: Results,
  profile: Profile,
  devices: Devices,
  chat: Chat,
};

export const Ad: React.FC<AdProps> = ({ cta, vo, music }) => {
  const slots = layout(vo);
  const total = slots.reduce((n, s) => n + s.dur, 0);
  return (
    <AbsoluteFill style={{ background: C.ivory }}>
      <Backdrop />
      {music && <Html5Audio src={staticFile(MUSIC_FILE)} volume={(f) => musicVolume(f, slots, vo, total)} />}
      {slots.map((s, i) => {
        const View = s.id === "end" ? null : VIEWS[s.id];
        return (
          <Sequence key={s.id} from={s.from} durationInFrames={s.dur} premountFor={30} name={s.id}>
            {View ? <View dur={s.dur} caption={s.caption} /> : <End dur={s.dur} caption="" cta={cta} />}
            {vo[i] != null && (
              <Sequence from={LEAD} layout="none" name={`głos ${i + 1}`}>
                <Html5Audio src={staticFile(voFile(i))} />
              </Sequence>
            )}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
