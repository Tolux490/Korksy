/**
 * Wyciąga teksty interfejsu (JSX, etykiety, komunikaty, e-maile) z src/ do docs/teksty/.
 * Treści wpisywane przez użytkowników (profile, opinie) są w bazie, więc tu ich nie ma.
 *
 *   npx tsx scripts/extract-ui-texts.mts
 *
 * Wynik: docs/teksty/teksty-interfejsu.md (do poprawy przez redaktora / inne AI)
 *        docs/teksty/teksty-interfejsu.json (ID → plik, linia, oryginał — do wstawienia poprawek z powrotem)
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
// geo.ts: nazwy miast i dzielnic to dane, nie zdania do redakcji
const SKIP_FILES = [/[\\/]lib[\\/]geo\.ts$/,/\.test\.tsx?$/, /database\.types\.ts$/, /[\\/]components[\\/]ui[\\/]/, /[\\/]lib[\\/]supabase[\\/]/, /proxy\.ts$/];
const SKIP_ATTRS = new Set(["allow", "className", "href", "id", "name", "htmlFor", "type", "key", "src", "rel", "target", "variant", "size", "role", "value", "defaultValue", "inputMode", "autoComplete", "accept", "method", "action", "align", "side", "lang", "tone", "icon"]);
const TEXT_ATTRS: Record<string, string> = { placeholder: "placeholder", title: "podpowiedź", alt: "opis obrazka", "aria-label": "etykieta dla czytnika ekranu", label: "etykieta" };
const SKIP_CALLS = new Set(["select", "from", "eq", "neq", "in", "is", "not", "or", "order", "rpc", "gte", "gt", "lt", "lte", "range", "limit", "ilike", "match", "channel", "on", "storage", "redirect", "revalidatePath", "fetch", "get", "set", "has", "includes", "startsWith", "endsWith", "split", "replace", "join", "padEnd", "toLocaleString", "createSignedUrl", "upload", "list", "remove", "cn", "cva", "log", "info", "warn", "error", "Error", "headers", "searchParams", "getAll", "regex", "querySelector", "addEventListener", "removeEventListener", "json", "parse", "stringify", "useActionState", "setConfig", "Intl", "DateTimeFormat", "NumberFormat", "URL", "encodeURIComponent"]);
// klucze obiektów z danymi technicznymi (nagłówki HTTP, style, formaty dat, adresy)
const TECH_KEYS = new Set(["Content-Type", "Cache-Control", "Content-Disposition", "Authorization", "timeZone", "media", "width", "height", "backgroundColor", "color", "url", "href", "template", "short", "src", "type"]);
const LABEL_KEYS = new Set(["label", "title", "description", "message", "error", "placeholder", "subject", "text", "hint", "name", "short_name"]);
const TAILWIND = /(^|\s)(flex|grid|block|hidden|inline|text-|bg-|px-|py-|p-\d|m[trblxy]?-|w-|h-|gap-|rounded|border|items-|justify-|font-|hover:|md:|sm:|lg:|size-|shrink|truncate|absolute|relative)/;

interface Entry {
  id: string;
  file: string;
  line: number;
  kind: string;
  text: string;
  context?: string;
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.tsx?$/.test(p) && !SKIP_FILES.some((r) => r.test(p)) ? [p] : [];
  });
}

const looksLikeText = (s: string) => {
  const t = s.trim();
  // same wstawki programu ({liczba}%, {a} · {b}) — nie ma czego redagować
  if (!/\p{L}/u.test(t.replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, ""))) return false;
  if (TAILWIND.test(t)) return false;
  if (/^[/#?@.]|^https?:|^\w+:\/\//.test(t)) return false; // ścieżki, adresy
  if (/^[a-z0-9_.\-/:*,()!=&|]+$/.test(t)) return false; // identyfikatory, zapytania
  return /\s/.test(t) || /[^\x00-\x7F]/.test(t) || /^[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]/.test(t);
};

/** Tekst szablonu z wyrażeniami jako {wyrażenie} — redaktor ma je zostawić bez zmian. */
function templateText(node: ts.TemplateExpression, sf: ts.SourceFile) {
  let out = node.head.text;
  for (const span of node.templateSpans) out += `{${span.expression.getText(sf)}}${span.literal.text}`;
  return out;
}

/** Cała treść elementu JSX (dzieci-elementy jako [..], wyrażenia jako {..}) — kontekst dla kawałków tekstu. */
function elementText(el: ts.JsxElement, sf: ts.SourceFile): string {
  return el.children
    .map((c) => {
      if (ts.isJsxText(c)) return c.text.replace(/\s+/g, " ");
      if (ts.isJsxExpression(c)) {
        const e = c.expression;
        if (!e) return "";
        if (ts.isStringLiteral(e)) return e.text;
        return `{${e.getText(sf).replace(/\s+/g, " ").slice(0, 40)}}`;
      }
      if (ts.isJsxElement(c)) return `[${elementText(c, sf)}]`;
      return "[…]";
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function callName(node: ts.Node): string | undefined {
  let n: ts.Node | undefined = node.parent;
  while (n && (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isConditionalExpression(n) || ts.isBinaryExpression(n))) n = n.parent;
  if (n && (ts.isCallExpression(n) || ts.isNewExpression(n))) {
    const e = n.expression;
    if (ts.isIdentifier(e)) return e.text;
    if (ts.isPropertyAccessExpression(e)) return e.name.text;
  }
  return undefined;
}

const entries: Entry[] = [];
const seen = new Set<string>();
function add(file: string, sf: ts.SourceFile, node: ts.Node, kind: string, text: string, context?: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean || !looksLikeText(clean)) return;
  const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const key = `${file}:${line}:${clean}`;
  if (seen.has(key)) return;
  seen.add(key);
  entries.push({ id: "", file, line, kind, text: clean, context: context && context !== clean ? context : undefined });
}

for (const path of walk(join(ROOT, "src"))) {
  const file = relative(ROOT, path).replace(/\\/g, "/");
  const sf = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;

    if (ts.isJsxText(node)) {
      const parent = node.parent;
      add(file, sf, node, "tekst", node.text, ts.isJsxElement(parent) ? elementText(parent, sf) : undefined);
      return;
    }

    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(sf);
      if (SKIP_ATTRS.has(name) || name.startsWith("data-")) return;
      const init = node.initializer;
      if (init && ts.isStringLiteral(init)) add(file, sf, init, TEXT_ATTRS[name] ?? (name === "confirm" ? "pytanie potwierdzające" : "komunikat"), init.text);
      else ts.forEachChild(node, visit);
      return;
    }

    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) {
      const call = callName(node);
      if (call && SKIP_CALLS.has(call)) return;
      const parent = node.parent;
      // klucze obiektów, case "x":, porównania === "x" — to identyfikatory, nie teksty
      if (ts.isPropertyAssignment(parent) && parent.name === node) return;
      if (ts.isCaseClause(parent) || ts.isLiteralTypeNode(parent) || ts.isElementAccessExpression(parent)) return;
      if (ts.isBinaryExpression(parent) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(parent.operatorToken.kind)) return;
      const text = ts.isTemplateExpression(node) ? templateText(node, sf) : node.text;
      const key = ts.isPropertyAssignment(parent) ? parent.name.getText(sf).replace(/["']/g, "") : undefined;
      if (key && LABEL_KEYS.has(key) && /\p{L}/u.test(text) && !TAILWIND.test(text) && !/^[/#]/.test(text)) {
        const clean = text.replace(/\s+/g, " ").trim();
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        if (!seen.has(`${file}:${line}:${clean}`)) {
          seen.add(`${file}:${line}:${clean}`);
          entries.push({ id: "", file, line, kind: key === "error" ? "komunikat błędu" : key === "message" ? "komunikat" : "etykieta", text: clean });
        }
        return;
      }
      if (key && TECH_KEYS.has(key)) return;
      add(file, sf, node, key ? "etykieta" : "napis", text);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

entries.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
entries.forEach((e, i) => (e.id = `T${String(i + 1).padStart(4, "0")}`));

const SECTION_NAMES: [RegExp, string][] = [
  [/^src\/app\/page\.tsx|^src\/app\/(szukaj|korepetytor|korepetycje|z)\//, "Strony publiczne (główna, wyszukiwarka, profil, SEO, zaproszenie)"],
  [/^src\/app\/\(auth\)|^src\/app\/auth|^src\/app\/konto/, "Logowanie, rejestracja, konto"],
  [/^src\/app\/rezerwacja/, "Rezerwacja i płatność"],
  [/^src\/app\/panel/, "Panel rodzica / ucznia"],
  [/^src\/app\/(tutor|onboarding)/, "Panel korepetytora i kreator"],
  [/^src\/app\/wiadomosci/, "Wiadomości"],
  [/^src\/app\/admin/, "Panel admina"],
  [/^src\/lib\/notifications/, "E-maile"],
  [/^src\/components/, "Wspólne elementy (nagłówek, menu, karty)"],
  [/.*/, "Pozostałe (komunikaty serwera, etykiety statusów)"],
];
const sectionOf = (file: string) => SECTION_NAMES.find(([r]) => r.test(file))![1];

const md: string[] = [
  "# Teksty interfejsu — do redakcji",
  "",
  `Wszystkie stałe napisy aplikacji (bez treści wpisywanych przez użytkowników). Liczba tekstów: ${entries.length}.`,
  "",
  "## Instrukcja dla redaktora",
  "",
  "- Popraw polszczyznę tak, żeby brzmiała naturalnie, prosto i przyjaźnie (zwracamy się do użytkownika na „Ty”). Zostaw sens.",
  "- **Nie zmieniaj ID** (T0001…) ani kolejności. Oddaj listę w tym samym formacie: `ID | nowy tekst`.",
  "- Fragmenty w nawiasach klamrowych, np. `{formatPLN(amount)}` albo `{tutor.display_name}`, to wartości wstawiane przez program (kwota, imię, data). Zostaw je dokładnie tak, jak są — możesz je tylko przesunąć w zdaniu.",
  "- `{BRAND_NAME}` to nazwa aplikacji (obecnie „Korki”, może się zmienić) — nie wpisuj nazwy na sztywno.",
  "- Aplikacja: rezerwacja i opłacanie korepetycji online (rodzice, uczniowie 18+, korepetytorzy, admin). Ton: prosty, konkretny, bez żargonu i bez kalek z angielskiego.",
  "- Kolumna „kontekst” pokazuje całe zdanie, gdy tekst jest pocięty przez link lub pogrubienie (części w `[…]` to osobne elementy, np. link).",
  "- Jeśli tekst jest dobry — pomiń go (oddaj tylko zmienione ID).",
  "- Teksty w e-mailach, komunikatach błędów i etykietach dla czytników ekranu też są widoczne dla ludzi — popraw je tak samo.",
  "",
];
let section = "";
let currentFile = "";
for (const e of [...entries].sort((a, b) => SECTION_NAMES.findIndex(([r]) => r.test(a.file)) - SECTION_NAMES.findIndex(([r]) => r.test(b.file)) || a.id.localeCompare(b.id))) {
  const s = sectionOf(e.file);
  if (s !== section) {
    section = s;
    md.push(`## ${s}`, "");
  }
  if (e.file !== currentFile) {
    currentFile = e.file;
    md.push(`### \`${e.file}\``, "", "| ID | rodzaj | tekst | kontekst |", "| --- | --- | --- | --- |");
  }
  const cell = (s?: string) => (s ?? "").replace(/\|/g, "\\|");
  md.push(`| ${e.id} | ${e.kind} | ${cell(e.text)} | ${cell(e.context)} |`);
  const next = entries[entries.indexOf(e) + 1];
  if (!next || next.file !== e.file) md.push("");
}

mkdirSync(join(ROOT, "docs/teksty"), { recursive: true });
writeFileSync(join(ROOT, "docs/teksty/teksty-interfejsu.md"), md.join("\n"));
writeFileSync(join(ROOT, "docs/teksty/teksty-interfejsu.json"), JSON.stringify(entries, null, 2));
console.log(`Zapisano ${entries.length} tekstów z ${new Set(entries.map((e) => e.file)).size} plików → docs/teksty/`);
