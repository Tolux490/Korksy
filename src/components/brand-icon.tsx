/**
 * Rysunek ikon aplikacji (src/app/icon.tsx, apple-icon.tsx): jasne tło na całą powierzchnię
 * i zielona kartka „Kalendarz z k.” (geometria jak w BrandMark). Limonka zostaje na zieleni, bo na bieli ginie.
 */
const GREEN = "#006d48";
const LIME = "#d9ef7c";
const IVORY = "#fbfaf6";

/** `mark` = jaką część boku zajmuje znak (zapas na maskę Androida / zaokrąglenie iOS). */
export function BrandIcon({ px, mark }: { px: number; mark: number }) {
  const s = Math.round(px * mark);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: IVORY }}>
      <svg width={s} height={s} viewBox="0 0 120 120">
        <rect x="12" y="20" width="96" height="92" rx="26" fill={GREEN} />
        <rect x="34" y="8" width="11" height="24" rx="5.5" fill={GREEN} />
        <rect x="75" y="8" width="11" height="24" rx="5.5" fill={GREEN} />
        <rect x="36.5" y="14" width="6" height="12" rx="3" fill={LIME} />
        <rect x="77.5" y="14" width="6" height="12" rx="3" fill={LIME} />
        <path d="M42 44V94M70 60 48 76 72 94" fill="none" stroke="#ffffff" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="88" cy="89" r="7.5" fill={LIME} />
      </svg>
    </div>
  );
}
