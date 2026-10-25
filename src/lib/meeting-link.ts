import { z } from "zod";

/** Te same domeny co CHECK w bazie (20260928002800): tylko znani dostawcy wideo, żeby nie podsuwać uczniom obcych stron. */
const PROVIDERS = [
  { host: "zoom.us", name: "Zoom" },
  { host: "meet.google.com", name: "Google Meet" },
  { host: "teams.microsoft.com", name: "Microsoft Teams" },
  { host: "teams.live.com", name: "Microsoft Teams" },
  { host: "whereby.com", name: "Whereby" },
  { host: "meet.jit.si", name: "Jitsi" },
] as const;

/** Nazwa dostawcy dla adresu (null = nieznany albo zły adres). */
export function meetingProvider(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    return PROVIDERS.find((p) => u.hostname === p.host || u.hostname.endsWith(`.${p.host}`))?.name ?? null;
  } catch {
    return null;
  }
}

/** Pusty = brak własnego linku (pokój Jitsi dla każdej lekcji). */
export const meetingLinkSchema = z
  .string()
  .trim()
  .max(300, { error: "Link jest za długi." })
  .refine((v) => v === "" || meetingProvider(v) !== null, { error: "Wklej link https do Zooma, Google Meet, Teams, Whereby albo Jitsi." })
  .transform((v) => v || null);

/** Dopisek na przycisku: " (Zoom)" przy własnym linku korepetytora; przy domyślnym Jitsi nic. */
export function joinVia(url: string): string {
  const name = meetingProvider(url);
  return name && name !== "Jitsi" ? ` (${name})` : "";
}
