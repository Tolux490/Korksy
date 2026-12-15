import React from "react";
import { Composition, staticFile } from "remotion";
import { getAudioDurationInSeconds } from "@remotion/media-utils";
import { Ad, type AdProps } from "./Ad";
import { AD2_FRAMES, Ad2 } from "./v2/Ad2";
import { FPS, H, W } from "./theme";
import { MUSIC_FILE, SCENES, totalFrames, voFile } from "./timing";

const defaults: AdProps = {
  cta: "korksy.pl",
  vo: SCENES.map(() => null),
  music: false,
};

/** Sprawdza, które pliki public/vo/0N.mp3 istnieją, i dopasowuje długość scen do nagrań. */
async function voDurations(): Promise<(number | null)[]> {
  return Promise.all(
    SCENES.map(async (_, i) => {
      const url = staticFile(voFile(i));
      try {
        const head = await fetch(url, { method: "HEAD" });
        if (!head.ok) return null;
        return await getAudioDurationInSeconds(url);
      } catch {
        return null;
      }
    }),
  );
}

export const RemotionRoot: React.FC = () => (
  <>
  {/* v2: wersja reklamowa (FB/IG/TikTok), src/v2 */}
  <Composition id="korksy-v2" component={Ad2} width={W} height={H} fps={FPS} durationInFrames={AD2_FRAMES} defaultProps={{ cta: "korksy.pl" }} />
  <Composition
    id="korksy-9x16"
    component={Ad}
    width={W}
    height={H}
    fps={FPS}
    durationInFrames={totalFrames(defaults.vo)}
    defaultProps={defaults}
    calculateMetadata={async ({ props }) => {
      const vo = await voDurations();
      const music = await fetch(staticFile(MUSIC_FILE), { method: "HEAD" }).then((r) => r.ok, () => false);
      return { durationInFrames: totalFrames(vo), props: { ...props, vo, music } };
    }}
  />
  </>
);
