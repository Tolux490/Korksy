/**
 * Dane firmy do regulaminu i polityki prywatności. Do uzupełnienia po założeniu spółki;
 * dopóki DRAFT = true, strony prawne pokazują informację o wersji roboczej.
 */
export const LEGAL = {
  DRAFT: true,
  updatedAt: "23.10.2026",
  company: "[nazwa firmy]",
  address: "[adres siedziby]",
  registry: "[KRS albo CEIDG]",
  nip: "[NIP]",
  email: "[adres e-mail do kontaktu]",
} as const;
