import { Config } from "@remotion/cli/config";

// H.264 MP4 1080x1920 30 kl./s: od razu do TikToka, Reels, Shorts i Meta Ads.
Config.setEntryPoint("src/index.ts");
Config.setCodec("h264");
Config.setPixelFormat("yuv420p");
Config.setCrf(16);
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(95);
Config.setOverwriteOutput(true);
// Port 3000 zajmuje serwer korki (npm run dev), z którego nagrywamy ujęcia.
Config.setStudioPort(3200);
Config.setRendererPort(3210);
