import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";
import { BRAND_NAME } from "@/lib/brand";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Polityka prywatności",
  description: `Jakie dane zbiera ${BRAND_NAME}, po co, komu je przekazujemy i jakie masz prawa.`,
};

const SECTIONS: LegalSection[] = [
  {
    title: "Administrator danych",
    paragraphs: [
      `Administratorem Twoich danych osobowych jest ${LEGAL.company}, ${LEGAL.address}, NIP ${LEGAL.nip}. W sprawach danych osobowych napisz na ${LEGAL.email}.`,
    ],
  },
  {
    title: "Jakie dane zbieramy",
    items: [
      "Dane konta: imię i nazwisko, e-mail, hasło (zaszyfrowane), opcjonalnie telefon i miasto.",
      "Dane dziecka: tylko imię i poziom nauki, opcjonalnie cele i uwagi dla korepetytora. Nie zbieramy nazwiska, daty urodzenia ani szkoły dziecka.",
      "Dane korepetytora: profil (zdjęcie, opis, wykształcenie, doświadczenie, przedmioty, ceny, lokalizacja), dokumenty do weryfikacji, dane do wypłat w Stripe.",
      "Lekcje i płatności: terminy, kwoty, statusy, zwroty, saldo. Danych karty nie widzimy, przetwarza je Stripe.",
      "Wiadomości i pliki wysłane w czacie, notatki z lekcji, opinie.",
      "Kalendarz korepetytora (jeśli go podłączy): tylko godziny zajętości, bez tytułów, opisów i uczestników wydarzeń.",
      "Dane techniczne: adres IP i czas logowania, potrzebne do bezpieczeństwa i ochrony przed nadużyciami.",
    ],
  },
  {
    title: "Po co i na jakiej podstawie",
    items: [
      "Prowadzenie konta, rezerwacje, płatności, wiadomości i rozliczenia: wykonanie umowy (art. 6 ust. 1 lit. b RODO).",
      "Księgowość i podatki: obowiązek prawny (art. 6 ust. 1 lit. c RODO).",
      "Bezpieczeństwo, limity prób logowania, wykrywanie nadużyć, rozpatrywanie sporów i dochodzenie roszczeń: nasz prawnie uzasadniony interes (art. 6 ust. 1 lit. f RODO).",
      "E-maile o nowościach: Twoja zgoda (art. 6 ust. 1 lit. a RODO), którą możesz wycofać w ustawieniach konta.",
      "Weryfikacja korepetytora (tożsamość, zaświadczenie o niekaralności z rejestru): prawnie uzasadniony interes w ochronie dzieci korzystających z serwisu.",
    ],
  },
  {
    title: "Komu przekazujemy dane",
    paragraphs: ["Korepetytor widzi imię ucznia, jego poziom i cele oraz imię płacącego. Płacący widzi profil korepetytora. Poza tym dane przetwarzają w naszym imieniu:"],
    items: [
      "Supabase: baza danych, logowanie i pliki (serwery w Irlandii, UE).",
      "Vercel: hosting aplikacji (serwery w Irlandii, UE; firma z USA).",
      "Stripe: płatności, zwroty i wypłaty dla korepetytorów (w zakresie płatności także jako osobny administrator).",
      "Resend: wysyłka e-maili (firma z USA).",
      "Jitsi Meet (8x8): połączenia wideo podczas lekcji online.",
      "Google: tylko jeśli logujesz się kontem Google.",
    ],
  },
  {
    title: "Przekazywanie danych poza UE",
    paragraphs: [
      "Część dostawców ma siedzibę w USA. Przekazujemy im dane na podstawie decyzji Komisji Europejskiej w sprawie EU-US Data Privacy Framework albo standardowych klauzul umownych zatwierdzonych przez Komisję.",
    ],
  },
  {
    title: "Jak długo przechowujemy dane",
    items: [
      "Dane konta: do usunięcia konta. Po prośbie o usunięcie blokujemy konto od razu, a dane osobowe usuwamy po 30 dniach (w tym czasie możemy konto przywrócić, jeśli to była pomyłka).",
      "Dokumenty księgowe i historia płatności: 5 lat od końca roku, w którym nastąpiła płatność. Po usunięciu konta przechowujemy je bez imion, opisów i treści wiadomości.",
      "Liczniki prób logowania: do 2 dni.",
      "Dokumenty z weryfikacji korepetytora: do zakończenia weryfikacji albo usunięcia konta.",
    ],
  },
  {
    title: "Twoje prawa",
    items: [
      "Dostęp do danych i ich kopia: przycisk „Pobierz moje dane” w ustawieniach konta (plik JSON).",
      "Sprostowanie: zmienisz dane w ustawieniach konta i profilu.",
      "Usunięcie: przycisk „Usuń konto” w ustawieniach konta.",
      "Ograniczenie przetwarzania, sprzeciw i przeniesienie danych: napisz do nas.",
      "Wycofanie zgody marketingowej: w ustawieniach konta, w każdej chwili.",
      "Skarga do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa), jeśli uważasz, że przetwarzamy dane niezgodnie z prawem.",
    ],
  },
  {
    title: "Dzieci",
    paragraphs: [
      "Konto dziecka zakłada i nadzoruje rodzic. O dziecku zbieramy minimum danych potrzebnych do lekcji. Dziecko nie płaci i nie pisze do korepetytorów samodzielnie.",
    ],
  },
  {
    title: "Pliki cookies",
    paragraphs: [
      "Używamy wyłącznie plików niezbędnych do działania serwisu: utrzymania sesji po zalogowaniu i zabezpieczeń. Nie używamy cookies reklamowych ani analitycznych firm trzecich, dlatego nie pytamy o zgodę na cookies.",
    ],
  },
  {
    title: "Bezpieczeństwo",
    paragraphs: [
      "Dane przesyłamy szyfrowanym połączeniem. Dostęp do danych w bazie ograniczają reguły, które pozwalają każdemu zobaczyć tylko własne lekcje, wiadomości i płatności. Pliki z czatu i dokumenty są prywatne i otwierają się tylko przez jednorazowe linki ważne kilkadziesiąt sekund.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Polityka prywatności"
      intro={`Tu wyjaśniamy, jakie dane zbiera ${BRAND_NAME}, po co ich używamy, komu je przekazujemy i jak możesz z nich odzyskać kontrolę. Zbieramy tylko to, czego potrzebujemy do lekcji i płatności.`}
      sections={SECTIONS}
    />
  );
}
