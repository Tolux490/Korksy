import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";
import { BRAND_NAME } from "@/lib/brand";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Regulamin",
  description: `Zasady korzystania z serwisu ${BRAND_NAME}: rezerwacje, płatności, odwołania, zwroty i reklamacje.`,
};

const SECTIONS: LegalSection[] = [
  {
    title: "Kto prowadzi serwis",
    paragraphs: [
      `Serwis ${BRAND_NAME} prowadzi ${LEGAL.company}, ${LEGAL.address}, ${LEGAL.registry}, NIP ${LEGAL.nip} (dalej: „my”). Kontakt: ${LEGAL.email}.`,
      "Serwis łączy rodziców i uczniów z korepetytorami. Pomagamy znaleźć korepetytora, zarezerwować termin, zapłacić i rozliczyć lekcję. Lekcję prowadzi korepetytor, a umowa o lekcję zawierana jest między nim a płacącym. My świadczymy usługę pośrednictwa i obsługi płatności.",
    ],
  },
  {
    title: "Definicje",
    items: [
      "Płacący: rodzic albo pełnoletni uczeń, który rezerwuje i opłaca lekcje.",
      "Uczeń: osoba, która uczestniczy w lekcji. Uczeń niepełnoletni korzysta z serwisu przez konto rodzica.",
      "Korepetytor: osoba, która prowadzi lekcje i ma w serwisie profil.",
      "Lekcja: zajęcia w ustalonym terminie, online albo stacjonarnie.",
      "Saldo: środki zapisane na koncie płacącego, np. po zwrocie za odwołaną lekcję.",
    ],
  },
  {
    title: "Konto",
    items: [
      "Konto może założyć osoba pełnoletnia. Dla dziecka konto zakłada rodzic, który odpowiada za korzystanie z serwisu przez dziecko.",
      "Podajesz prawdziwe dane i dbasz o bezpieczeństwo hasła. Konto jest osobiste.",
      "Możesz w każdej chwili usunąć konto w ustawieniach. Zasady usuwania danych opisuje Polityka prywatności.",
      "Możemy zawiesić konto, które łamie regulamin albo prawo. Napiszemy, dlaczego, chyba że zabrania tego prawo.",
    ],
  },
  {
    title: "Wymagania techniczne",
    paragraphs: [
      "Do korzystania z serwisu potrzebujesz urządzenia z dostępem do internetu, aktualnej przeglądarki i adresu e-mail. Lekcje online odbywają się w przeglądarce, potrzebne są kamera i mikrofon.",
    ],
  },
  {
    title: "Rezerwacja i płatność",
    items: [
      "Rezerwujesz wolny termin z kalendarza korepetytora. Termin jest zarezerwowany po opłaceniu lekcji.",
      "Płacisz z góry przez operatora płatności Stripe (BLIK, karta i inne dostępne metody) albo z salda. Pieniądze przekazujemy korepetytorowi po lekcji, gdy minie czas na zgłoszenie problemu.",
      "Cena lekcji jest widoczna przed płatnością i zawiera wszystkie opłaty. Płacący nie płaci nam żadnej dodatkowej prowizji.",
      "Pakiety lekcji są ważne przez okres podany przy zakupie. Niewykorzystane lekcje po tym czasie przepadają, chyba że postanowimy inaczej przy rozpatrywaniu reklamacji.",
      "Jeśli korepetytor akceptuje rezerwacje ręcznie i nie zrobi tego w wyznaczonym czasie, rezerwacja wygasa, a pieniądze wracają w całości.",
    ],
  },
  {
    title: "Odwołania, nieobecności i zwroty",
    items: [
      "Każdy korepetytor ustala okno bezpłatnego odwołania: 12, 24 albo 48 godzin. Widzisz je przed rezerwacją.",
      "Jeśli odwołasz lekcję wcześniej niż przed upływem tego okna, dostaniesz pełny zwrot (albo lekcja wróci do pakietu).",
      "Jeśli odwołasz później albo nie przyjdziesz na lekcję, lekcja jest płatna.",
      "Pierwszą lekcję z nowym korepetytorem możesz odwołać bez kosztów do 2 godzin przed jej rozpoczęciem.",
      "Jeśli korepetytor odwoła lekcję albo nie przyjdzie, dostajesz pełny zwrot.",
      "Zwrot trafia domyślnie na saldo w serwisie, z którego zapłacisz za kolejne lekcje. Możesz też wybrać zwrot na kartę lub konto, z którego płaciłeś. Środki z salda możesz w każdej chwili wypłacić.",
      "Przeniesienie terminu proponujesz w aplikacji, a korepetytor je akceptuje albo odrzuca.",
    ],
  },
  {
    title: "Problem z lekcją i spory",
    paragraphs: [
      "Jeśli lekcja się nie odbyła albo odbyła się inaczej, niż ustalono, zgłoś problem w szczegółach lekcji w ciągu 48 godzin od jej zakończenia. Do czasu rozpatrzenia wstrzymujemy wypłatę dla korepetytora. Sprawdzamy wyjaśnienia obu stron i historię rozmowy, a potem decydujemy o pełnym zwrocie, częściowym zwrocie albo wypłacie dla korepetytora.",
    ],
  },
  {
    title: "Odstąpienie od umowy",
    paragraphs: [
      "Konsument może odstąpić od umowy zawartej na odległość w ciągu 14 dni bez podania przyczyny. Rezerwując lekcję na termin przed upływem tych 14 dni, prosisz o wykonanie usługi przed końcem terminu na odstąpienie. Po wykonaniu lekcji prawo odstąpienia wygasa. Przed lekcją możesz ją odwołać na zasadach z punktu o odwołaniach.",
      "Korepetytor może być osobą prywatną, która nie prowadzi działalności gospodarczej. Wtedy przepisy o prawach konsumenta nie dotyczą umowy z korepetytorem, ale zasady odwołań i zwrotów z tego regulaminu obowiązują zawsze.",
    ],
  },
  {
    title: "Zasady dla korepetytorów",
    items: [
      "Korepetytor podaje prawdziwe informacje o sobie, wykształceniu i doświadczeniu oraz prowadzi lekcje rzetelnie i punktualnie.",
      "Wypłaty realizuje Stripe na konto bankowe korepetytora po założeniu konta wypłat i potwierdzeniu tożsamości.",
      "Pobieramy opłatę za obsługę od każdej opłaconej lekcji. Wysokość opłaty zależy od planu (Free albo Pro) i od tego, czy uczeń przyszedł z serwisu, czy z zaproszenia korepetytora. Aktualne stawki i cena planu Pro są w panelu korepetytora w zakładce Plan. O zmianie stawek informujemy z 15-dniowym wyprzedzeniem.",
      "Korepetytor sam rozlicza podatek od swoich przychodów. W panelu pokazujemy sumy przychodów, które w tym pomagają.",
      "Częste odwołania i nieobecności obniżają pozycję w wynikach. Trzy nieobecności mogą skutkować zawieszeniem profilu.",
    ],
  },
  {
    title: "Kolejność wyników wyszukiwania",
    paragraphs: [
      "Domyślna kolejność („trafność”) zależy od: średniej oceny, liczby lekcji w ostatnich 90 dniach, szybkości odpowiedzi na wiadomości, odsetka odwołanych lekcji, kompletności profilu i planu Pro (korepetytorzy w planie Pro dostają dodatkowe punkty). Nowi korepetytorzy przez pierwsze 30 dni dostają niewielki bonus, żeby mogli zdobyć pierwszych uczniów. Wyniki możesz też sortować według ceny, oceny albo najbliższego terminu.",
    ],
  },
  {
    title: "Wiadomości i kontakt poza serwisem",
    items: [
      "Do pierwszej opłaconej lekcji ukrywamy w wiadomościach numery telefonów, adresy e-mail i linki. Pliki można wysyłać po pierwszej opłaconej lekcji.",
      "Nie wolno namawiać do płacenia za lekcje z pominięciem serwisu, jeśli uczeń przyszedł z wyszukiwarki. Płatność poza serwisem pozbawia ochrony zwrotów i rozpatrywania sporów.",
    ],
  },
  {
    title: "Opinie",
    items: [
      "Opinię może wystawić tylko płacący po odbytej lekcji, więc każda opinia pochodzi od osoby, która skorzystała z lekcji.",
      "Nie publikujemy opinii, które zawierają dane kontaktowe, wulgaryzmy albo treści niezgodne z prawem. Korepetytor może zgłosić opinię do sprawdzenia.",
    ],
  },
  {
    title: "Zgłaszanie nielegalnych treści",
    paragraphs: [
      `Wiadomość, opinię albo profil, które naruszają prawo lub regulamin, możesz zgłosić przyciskiem „zgłoś” przy treści albo mailem na ${LEGAL.email}. Rozpatrujemy zgłoszenia bez zbędnej zwłoki i informujemy o decyzji. Od decyzji o usunięciu treści lub zawieszeniu konta możesz się odwołać pod tym samym adresem.`,
    ],
  },
  {
    title: "Reklamacje",
    paragraphs: [
      `Reklamację dotyczącą działania serwisu albo płatności wyślij na ${LEGAL.email} albo zgłoś w aplikacji. Odpowiemy w ciągu 14 dni. Konsument może też skorzystać z pozasądowych sposobów rozwiązywania sporów, np. z pomocy miejskiego lub powiatowego rzecznika konsumentów.`,
    ],
  },
  {
    title: "Odpowiedzialność",
    paragraphs: [
      "Odpowiadamy za działanie serwisu i obsługę płatności. Za przebieg i treść lekcji odpowiada korepetytor. Nie odpowiadamy za przerwy w działaniu serwisu wynikające z przyczyn od nas niezależnych, ale staramy się je ograniczać i informować o planowanych pracach.",
    ],
  },
  {
    title: "Zmiany regulaminu",
    paragraphs: [
      "O zmianach regulaminu informujemy e-mailem i w serwisie co najmniej 15 dni przed ich wejściem w życie. Jeśli nie akceptujesz zmian, możesz usunąć konto przed tą datą.",
      "W sprawach nieuregulowanych stosuje się prawo polskie. Nie ograniczamy praw, które konsumentom przyznają przepisy.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Regulamin"
      intro={`Ten regulamin opisuje zasady korzystania z serwisu ${BRAND_NAME} przez rodziców, uczniów i korepetytorów. Najważniejsze w skrócie: płacisz z góry w serwisie, możesz bezpłatnie odwołać lekcję w oknie ustalonym przez korepetytora, a gdy coś pójdzie nie tak, pomagamy odzyskać pieniądze.`}
      sections={SECTIONS}
    />
  );
}
