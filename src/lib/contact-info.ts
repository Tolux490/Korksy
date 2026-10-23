/**
 * Wykrywanie danych kontaktowych w treściach publicznych i czacie
 * (SPEC.md "Ochrona przed omijaniem platformy").
 *
 * Lustro funkcji SQL public.find_contact_info — baza egzekwuje regułę, a ta
 * wersja daje natychmiastowy komunikat w formularzu. Obie przechodzą te same
 * przypadki z tests/fixtures/contact-info.json.
 */

export type ContactKind = "email" | "link" | "keyword" | "phone";

const EMAIL = /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\]|\smałpa\s)\s*[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const LINK_PREFIX = /(?:https?:\/\/|www\.)/i;
const LINK_DOMAIN = /(?<![\p{L}\p{N}_])[a-z0-9-]+\.(?:pl|com|net|org|eu|io|me|info|biz)(?![\p{L}\p{N}_])/iu;
const KEYWORD =
  /(?<![\p{L}\p{N}_])(?:whats\s?app|telegram|messenger|snapchat|insta|instagram|facebook|fb)(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}_])napisz\s+na(?![\p{L}\p{N}_])/iu;
const PHONE_CANDIDATE = /(?:\+|00)?[0-9][0-9 ().-]{7,}[0-9]/g;

export function findContactInfo(text: string | null | undefined): ContactKind | null {
  if (!text) return null;
  if (EMAIL.test(text)) return "email";
  if (LINK_PREFIX.test(text) || LINK_DOMAIN.test(text)) return "link";
  if (KEYWORD.test(text)) return "keyword";
  for (const match of text.matchAll(PHONE_CANDIDATE)) {
    if (match[0].replace(/\D/g, "").length >= 9) return "phone";
  }
  return null;
}

export const CONTACT_KIND_MESSAGE: Record<ContactKind, string> = {
  email: "Usuń adres e-mail. Z uczniami rozmawiasz przez czat w aplikacji.",
  link: "Usuń linki. Mogą prowadzić do danych kontaktowych.",
  keyword: "Usuń nazwy komunikatorów (WhatsApp, Messenger, Instagram i podobne).",
  phone: "Usuń numer telefonu. Kontakt udostępniamy po pierwszej opłaconej lekcji.",
};

export const MASK_TEXT = "[kontakt ukryty do pierwszej lekcji]";

// wersje globalne (do zamiany wszystkich wystąpień); handle po słowie-kluczu, np. "insta @anna.k"
const EMAIL_G = new RegExp(EMAIL.source, "gi");
const URL_G = /(?:https?:\/\/|www\.)\S+/gi;
const MASK_RUN = /(?:\[kontakt ukryty do pierwszej lekcji\][\s,;:.-]*){2,}/g;
const DOMAIN_G = new RegExp(LINK_DOMAIN.source, "giu");
const KEYWORD_G =
  /(?<![\p{L}\p{N}_])(?:whats\s?app|telegram|messenger|snapchat|insta|instagram|facebook|fb)(?![\p{L}\p{N}_])(?:\s*[:\-]?\s*@?[\p{L}\p{N}._]{2,})?|(?<![\p{L}\p{N}_])napisz\s+na(?![\p{L}\p{N}_])/giu;

/**
 * Czat przed pierwszą opłaconą lekcją (SPEC.md "Maskowanie w czacie"): dane kontaktowe
 * zastępujemy tekstem MASK_TEXT, a wiadomość oznaczamy flagą dla admina.
 */
export function maskContactInfo(text: string): { text: string; masked: boolean } {
  let out = text
    .replace(EMAIL_G, MASK_TEXT)
    .replace(URL_G, MASK_TEXT)
    .replace(DOMAIN_G, MASK_TEXT)
    .replace(KEYWORD_G, MASK_TEXT);
  out = out.replace(PHONE_CANDIDATE, (candidate) => (candidate.replace(/\D/g, "").length >= 9 ? MASK_TEXT : candidate));
  // kilka znalezisk obok siebie → jeden znacznik
  out = out.replace(MASK_RUN, `${MASK_TEXT} `).trim();
  return { text: out, masked: out !== text.trim() };
}
