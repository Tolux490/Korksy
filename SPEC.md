# Korkuj: specyfikacja aplikacji do korepetycji

Sep 28, 2026 · @Antek · wersja 1.1 (poprawki: patrz „Zmiany w wersji 1.1” na końcu)

## Przegląd i zakres prototypu

Korkuj (nazwa robocza) to „Booksy dla korepetytorów”: rodzic lub uczeń znajduje korepetytora, rezerwuje termin i płaci z góry (BLIK, P24, karta), a korepetytor dostaje kalendarz, automatyczne przypomnienia i gwarantowaną wypłatę. Prototyp ma działać end-to-end w trybie testowym Stripe.

**Role**

| Rola | Kto to | Główne cele |
| --- | --- | --- |
| Rodzic | Dorosły, który płaci; może mieć kilkoro dzieci (profile uczniów) | Znaleźć sprawdzonego korepetytora, zarezerwować, zapłacić, widzieć postępy |
| Uczeń dorosły | Maturzysta 18+, student, dorosły uczący się języka | To samo co rodzic, sam dla siebie |
| Uczeń niepełnoletni | Dziecko pod kontem rodzica | Widzi swoje lekcje, zadania i notatki; **nie płaci i nie rezerwuje sam** |
| Korepetytor | Student, nauczyciel, freelancer; z firmą lub bez | Znaleźć uczniów, ogarnąć kalendarz, dostać kasę bez gonienia ludzi |
| Admin | Zespół Korkuj | Moderacja, spory, zwroty, weryfikacja, statystyki |

**Stack prototypu**

| Warstwa | Wybór | Dlaczego |
| --- | --- | --- |
| Frontend | Next.js (App Router, **wersja przypięta w `package.json`**, bieżąca stabilna w chwili startu M1) + TypeScript + Tailwind v4 + shadcn/ui, jako PWA | Jeden kod na web i telefon, SEO dla stron korepetytorów |
| Backend / baza | Supabase: Postgres, Auth, Row Level Security, Storage, Realtime, pg_cron + pg_net | Znany stack, szybki start, darmowy plan na prototyp |
| Logika serwerowa | **Wyłącznie Next.js** (route handlers + server actions). Zadania cykliczne: `pg_cron` wywołuje przez `pg_net` chronione endpointy `/api/cron/*` (nagłówek `Authorization: Bearer CRON_SECRET`) | Cała logika Stripe w jednym runtime (Node), jedna baza kodu, łatwe testy. Vercel Cron na planie Hobby działa tylko raz dziennie, więc harmonogram trzyma Postgres |
| Płatności | Stripe Connect (konta Express) + Stripe Checkout + Stripe Billing | BLIK, Przelewy24 i karty w PLN, KYC korepetytorów robi Stripe |
| E-mail | Resend (lub Supabase SMTP) | Potwierdzenia, przypomnienia |
| SMS (później) | SMSAPI.pl | Przypomnienia dla rodziców |
| Lekcje online | Generowany link Jitsi Meet (bez własnego wideo) | Zero kosztów, działa od razu |
| Hosting | Vercel | Deploy z GitHuba |

**W prototypie (MVP)** rejestracja i role, profile korepetytorów, wyszukiwarka, dostępność, rezerwacja pojedyncza i cykliczna, płatność z góry, pakiety lekcji, odwołania z regułą 24 h, wypłaty po lekcji, czat z maskowaniem kontaktów, opinie, notatki z lekcji, panel admina, e-maile.

**Poza prototypem** natywne aplikacje, SMS, lekcje grupowe, własne wideo, program poleceń, abonament „Rodzina”, faktury automatyczne, aplikacja mobilna w sklepach.

## Funkcje: uczeń i rodzic

Rodzic ma w 3 kliknięciach znaleźć korepetytora, zarezerwować i zapłacić BLIK-iem; wszystko inne (przypomnienia, odwołania, postępy) dzieje się samo.

**1. Konto i profile uczniów**

1. Rejestracja: e-mail + hasło, logowanie Google, magic link. Wybór typu konta: „Rodzic” lub „Uczę się sam (18+)”.
2. Rodzic dodaje profile dzieci: imię, klasa / poziom (kl. 1 do 3, kl. 4 do 8, egzamin ósmoklasisty, liceum/technikum, matura podstawowa, matura rozszerzona, studia, dorośli), cele, uwagi (np. dysleksja: wolne pole tekstowe).
3. Opcjonalne zaproszenie dziecka e-mailem: dziecko dostaje konto tylko do podglądu lekcji, zadań i notatek.
4. Zapisane metody płatności (karta przez Stripe Customer), historia płatności, pobieranie potwierdzeń płatności PDF.

**2. Wyszukiwarka**

1. Filtry: przedmiot, poziom, forma (online / u korepetytora / u ucznia), miasto + dzielnica lub promień km, cena za 60 min (suwak), dostępność (dni tygodnia + pory: rano / po południu / wieczór), ocena min., „weryfikowany”, „lekcja próbna dostępna”.
2. Sortowanie: trafność (domyślnie, algorytm w sekcji Ochrona), cena rosnąco, ocena, najbliższy wolny termin.
3. Karta wyniku: zdjęcie, imię + pierwsza litera nazwiska, przedmioty, cena od, ocena + liczba opinii, znaczki (Zweryfikowany, Superkorepetytor), najbliższy wolny termin.
4. Strony SEO bez logowania: /korepetycje/matematyka/warszawa/mokotow, /korepetytor/\[slug\].

**3. Profil korepetytora (widok ucznia)**

1. Bio, wykształcenie, doświadczenie, wideo powitalne (link YouTube, opcjonalnie).
2. Cennik per przedmiot i poziom, długości lekcji (45 / 60 / 90 min), pakiety z rabatem, cena lekcji próbnej.
3. Kalendarz wolnych terminów na 4 tygodnie do przodu.
4. Opinie (tylko po odbytych i opłaconych lekcjach), średnia, rozkład gwiazdek.
5. Zasady odwołań korepetytora (standard 24 h lub własne 12 / 48 h).
6. Przycisk „Zarezerwuj” i „Napisz wiadomość”.

**4. Rezerwacja i płatność**

1. Wybór: przedmiot, poziom, dziecko, długość, forma, termin.
2. Typ: pojedyncza lekcja, lekcja próbna, seria cotygodniowa (np. co wtorek 17:00 przez 8 tygodni), pakiet (4 lub 8 lekcji do wykorzystania w 60 dni).
3. Pole „czego potrzebujesz” + załączniki (zdjęcie zadania, PDF).
4. Płatność z góry w Stripe Checkout: BLIK, Przelewy24, karta, Apple/Google Pay. Seria cotygodniowa: płatność za całą serię z góry albo co tydzień z zapisanej karty (wybór użytkownika).
5. Potwierdzenie e-mail + plik .ics do kalendarza.

**5. Po rezerwacji**

1. Moje lekcje: nadchodzące / przeszłe / odwołane, z filtrem po dziecku.
2. Przeniesienie terminu (propozycja nowego slotu, korepetytor akceptuje) i odwołanie z jasnym komunikatem: „Odwołujesz ponad 24 h przed, dostaniesz pełny zwrot” vs „poniżej 24 h, lekcja przepada”.
3. Link do lekcji online (Jitsi) aktywny 10 min przed startem.
4. Notatka z lekcji od korepetytora (co było, zadanie domowe, ocena postępu 1 do 5), pliki.
5. Po lekcji: prośba o opinię (gwiazdki + tekst), przycisk „Zgłoś problem” (48 h na zgłoszenie).
6. Saldo pakietu: „zostały 3 z 8 lekcji, ważne do 12.12”.

**6. Czat**

Wiadomości 1:1 z korepetytorem, załączniki, maskowanie numerów telefonów i e-maili przed pierwszą opłaconą lekcją w danej rozmowie (sekcja Ochrona).

## Funkcje: korepetytor

Korepetytor ma w 10 minut założyć profil i podłączyć wypłaty, a potem nie robić nic poza prowadzeniem lekcji: rezerwacje, przypomnienia, płatności i odwołania załatwia aplikacja.

**1. Onboarding (kreator 5 kroków, pasek postępu)**

1. Dane: imię, nazwisko, zdjęcie, miasto, telefon (weryfikacja SMS później, w prototypie tylko pole).
2. Przedmioty i poziomy: lista z tabeli `subjects`, dla każdego cena za 45 / 60 / 90 min, forma zajęć, adres lub promień dojazdu (km).
3. Bio (min. 150 znaków), wykształcenie, doświadczenie, link do wideo.
4. Dostępność: tygodniowy grafik (sekcja Kalendarz).
5. Wypłaty: przycisk „Podłącz konto do wypłat”, czyli Stripe Connect Express onboarding (dane osobowe, dowód, IBAN). Bez tego profil jest niewidoczny w wyszukiwarce.

Po kreatorze — status profilu: szkic / w weryfikacji / aktywny / zawieszony. Aktywacja automatyczna po kroku 5 + akceptacja regulaminu; admin może zawiesić.

**2. Pulpit (dashboard)**

1. Dziś i jutro: lista lekcji z godziną, uczniem, przedmiotem, linkiem online lub adresem.
2. Kafelki: zarobki w tym miesiącu, do wypłaty, liczba lekcji, średnia ocena, % odwołań.
3. Akcje wymagające reakcji: prośby o przeniesienie, nowe wiadomości, lekcje do oznaczenia jako odbyte, notatki do uzupełnienia.

**3. Kalendarz**

Widok dzień / tydzień / miesiąc, blokowanie terminów, urlopy, eksport i import iCal (Google Calendar: jednokierunkowy eksport w prototypie, dwukierunkowa synchronizacja później).

**4. Uczniowie (mini-CRM)**

1. Lista uczniów: imię, poziom, przedmiot, liczba lekcji, źródło (marketplace / własny), saldo pakietu, ostatnia lekcja.
2. Karta ucznia: historia lekcji, notatki prywatne (widzi tylko korepetytor), notatki dla rodzica, pliki.
3. **Zaproszenie własnego ucznia:** link lub QR (korkuj.pl/z/\[kod\]) albo e-mail. Uczeń z zaproszenia ma `source = own`, czyli niższą opłatę (sekcja Płatności).

**5. Lekcje**

1. Akceptacja rezerwacji: domyślnie automatyczna; opcja „akceptuję ręcznie” (wtedy 12 h na decyzję, potem auto-odrzucenie i zwrot).
2. Po lekcji: „Odbyła się” / „Uczeń nie przyszedł” / „Problem”. Brak reakcji = automatycznie odbyta 24 h po końcu.
3. Notatka z lekcji: szablon (temat, co poszło dobrze, nad czym pracować, zadanie domowe, postęp 1 do 5).
4. Odwołanie przez korepetytora: zawsze pełny zwrot dla ucznia, licznik odwołań obniża ranking.

**6. Finanse**

1. Historia: każda lekcja z kwotą brutto, prowizją, opłatą transakcyjną, kwotą netto, statusem wypłaty.
2. Saldo: „czeka na lekcję”, „dostępne”, „wypłacone”. Link do Stripe Express Dashboard.
3. Eksport CSV (do rozliczeń z urzędem skarbowym).
4. Licznik limitu działalności nierejestrowanej: suma przychodów w bieżącym kwartale vs limit (wartość limitu w konfiguracji, ostrzeżenie przy 80%).

**7. Plan i ustawienia**

Plan Free / Pro (zmiana, anulowanie, faktury za abonament), polityka odwołań (12 / 24 / 48 h), cena lekcji próbnej (0 zł do 100% ceny), wakacje (ukrycie w wyszukiwarce), powiadomienia.

## Funkcje: panel admina

Panel pod /admin, dostępny tylko dla `role = admin`; w prototypie wystarczą proste tabele z filtrami i akcjami.

1. **Użytkownicy:** lista, wyszukiwanie, podgląd profilu, zawieszenie / odwieszenie, reset hasła, zmiana roli.
2. **Korepetytorzy do weryfikacji:** kolejka profili (zdjęcie, bio, dokumenty), akcje: akceptuj / odrzuć z powodem / poproś o poprawkę. Nadawanie znaczków: Zweryfikowany (tożsamość + zaświadczenie z rejestru), Superkorepetytor (automatycznie, reguła w sekcji Ochrona).
3. **Lekcje:** wszystkie rezerwacje z filtrem po statusie, ręczna zmiana statusu z obowiązkowym komentarzem (log audytu).
4. **Spory:** zgłoszenia „Problem” z opisem obu stron, historia czatu, decyzje: pełny zwrot / częściowy zwrot (kwota) / wypłata dla korepetytora. Decyzja wywołuje Stripe refund lub transfer.
5. **Płatności:** lista płatności, zwrotów, transferów, status konta Connect każdego korepetytora, nieudane webhooki (ponowienie), **płatności wymagające uwagi** (np. spóźniona płatność za wygasłą blokadę, która nie dała się potwierdzić ani zwrócić automatycznie).
6. **Moderacja:** zgłoszone opinie i wiadomości, wykryte próby wymiany kontaktu (flagi z czatu).
7. **Konfiguracja (tabela `settings`):** stawki prowizji, minimalna opłata platformy, okno odwołania domyślne, czas auto-zakończenia lekcji, okno sporu, limit działalności nierejestrowanej, rabaty pakietów.
8. **Statystyki:** GMV, przychód platformy (po odjęciu kosztów Stripe), liczba aktywnych korepetytorów i uczniów, % lekcji opłaconych w aplikacji, % odwołań, konwersja lekcja próbna → stały uczeń.

## Kalendarz, rezerwacje i odwołania

Wolne sloty liczymy po stronie serwera z reguł dostępności minus zajęte lekcje; slot jest blokowany na czas płatności (`held`), żeby dwie osoby nie kupiły tej samej godziny.

**Reguły dostępności**

1. Strefa czasowa zawsze `Europe/Warsaw`; w bazie `timestamptz` w UTC.
2. `availability_rules`: dzień tygodnia + od + do (np. wt 16:00 do 20:00). Kilka zakresów na dzień.
3. `availability_exceptions`: data + zablokowane (urlop) albo dodatkowe godziny.
4. Ustawienia korepetytora: bufor między lekcjami (0 / 10 / 15 / 30 min), minimalne wyprzedzenie rezerwacji (domyślnie 12 h), maks. horyzont (domyślnie 8 tygodni), krok slotów (15 / 30 min).

**Statusy blokujące kalendarz** (jedna definicja, używana w constraincie i w algorytmie slotów): `held`, `scheduled`, `confirmed`.

**Algorytm wolnych slotów** (funkcja serwerowa `getAvailableSlots(tutorId, duration, from, to)` w Next.js, wystawiona jako `GET /api/tutors/[id]/slots`)

1. Rozwiń reguły tygodniowe na konkretne daty w zakresie (w czasie `Europe/Warsaw`, z poprawną obsługą zmiany czasu), nałóż wyjątki.
2. Podziel na sloty wg kroku, długość = wybrana długość lekcji.
3. Usuń sloty nachodzące na lekcje w statusach blokujących (z buforem przed i po).
4. Usuń sloty wcześniejsze niż teraz + minimalne wyprzedzenie.
5. Zwróć listę startów w UTC; frontend wyświetla w czasie polskim.

**Rezerwacja (kolejność operacji)**

1. Klient wybiera slot, serwer tworzy lekcję ze statusem `held` i `hold_expires_at = now + 35 min` (sprawdzenie kolizji w transakcji + constraint `EXCLUDE USING gist` na zakresie czasu per korepetytor).
2. Serwer tworzy Stripe Checkout Session z `expires_at = now + 30 min` (minimum wymagane przez Stripe) i zwraca URL. Blokada trwa **5 min dłużej niż sesja**, żeby płatność zakończona w ostatniej sekundzie sesji zawsze trafiła na lekcję `held`.
3. Webhook `checkout.session.completed` (opłacony) zmienia status na `confirmed`. Webhook `checkout.session.expired` albo cron (gdy `now > hold_expires_at`) zmienia `held` na `expired` i slot wraca.
4. **Płatność asynchroniczna:** jeśli `checkout.session.completed` przychodzi z `payment_status = unpaid`, serwer przedłuża `hold_expires_at` do `now + async_payment_hold_h` (z `settings`, domyślnie 24 h) i czeka na `async_payment_succeeded` / `_failed`.
5. **Spóźniona płatność** (płatność potwierdzona dla lekcji już `expired`): serwer próbuje ponownie zająć slot (`expired` → `confirmed`, constraint rozstrzyga kolizję). Jeśli slot jest zajęty: automatyczny pełny zwrot, e-mail do płacącego, wpis w `lesson_events`. Jeśli zwrot się nie uda: flaga „wymaga uwagi” w panelu admina.
6. **Lekcja próbna za 0 zł:** bez Stripe. Serwer w jednej transakcji sprawdza limit (1 darmowa próbna na parę uczeń + korepetytor), tworzy lekcję od razu jako `confirmed` (bez etapu `held`) i wysyła e-maile.
7. Seria cotygodniowa: tworzymy N lekcji naraz (ta sama godzina co tydzień), pomijamy tygodnie z kolizją i pokazujemy je użytkownikowi przed płatnością. Przy płatności z góry wszystkie N lekcji przechodzi `held` → `confirmed`. Przy płatności co tydzień — patrz „Lekcje cykliczne” w sekcji Stripe (status `scheduled`).
8. Lekcja z pakietu (kredyt już opłacony): serwer sprawdza saldo pakietu, tworzy lekcję od razu jako `confirmed` i zwiększa `lessons_used`.

**Zasady odwołań i przeniesień** (domyślne okno W = 24 h, korepetytor może ustawić 12 lub 48 h)

| Kto i kiedy | Co dostaje uczeń | Co dostaje korepetytor | Prowizja platformy | Status lekcji |
| --- | --- | --- | --- | --- |
| Uczeń odwołuje więcej niż W przed | 100% zwrotu (lub lekcja wraca do pakietu) | 0 zł | 0 zł | `cancelled` |
| Uczeń odwołuje mniej niż W przed | 0% zwrotu | 100% kwoty netto | normalna | `completed` (`late_cancel`) |
| Uczeń nie przyszedł (oznaczone przez korepetytora) | 0% zwrotu | 100% kwoty netto | normalna | `completed` (`student_no_show`) |
| Korepetytor odwołuje (kiedykolwiek przed lekcją) | 100% zwrotu | 0 zł, +1 do licznika odwołań | 0 zł | `cancelled` |
| Korepetytor nie przyszedł (zgłoszenie ucznia) | 100% zwrotu po weryfikacji | 0 zł, ostrzeżenie, 3 = zawieszenie | 0 zł | `disputed` → `cancelled` |
| Przeniesienie ponad W przed | bez kosztów, korepetytor akceptuje nowy slot | bez zmian | bez zmian | bez zmian (nowe `starts_at`) |
| Przeniesienie poniżej W przed | tylko za zgodą korepetytora | decyduje | bez zmian | bez zmian |

Wyjątek: pierwszą lekcję z nowym korepetytorem można odwołać bez kosztów do 2 h przed (zmniejsza strach przed rezerwacją).

Koszt transakcji Stripe przy pełnym zwrocie ponosi platforma (Stripe nie zwraca opłaty) — to świadomy koszt pozyskania zaufania; monitorowany w statystykach.

## Cykl życia lekcji

Każda lekcja ma jeden status w `lessons.status`; przejścia wykonuje tylko serwer (route handler, server action, webhook lub endpoint cron), nigdy frontend.

**Statusy (9):**

| Status | Znaczenie | Blokuje kalendarz |
| --- | --- | --- |
| `held` | slot zablokowany na czas płatności | tak |
| `scheduled` | lekcja z serii płaconej co tydzień, jeszcze nieopłacona | tak |
| `confirmed` | opłacona (lub z pakietu / darmowa próbna), czeka na odbycie | tak |
| `expired` | blokada lub termin płatności minął bez płatności | nie |
| `cancelled` | odwołana przed odbyciem; ewentualny zwrot pieniędzy zapisany w `refunds` | nie |
| `completed` | odbyta (lub późne odwołanie / nieobecność ucznia), czeka na okno sporu | nie |
| `disputed` | otwarte zgłoszenie problemu | nie |
| `paid_out` | wypłata przelana do korepetytora | nie |
| `refunded` | zwrot po odbyciu, wyłącznie decyzją admina w sporze (pełny) | nie |

**Reguły przejść (do zaimplementowania 1:1)**

1. `held` → `confirmed`: webhook z `metadata.lesson_ids` (opłacone). `held` → `expired`: webhook `checkout.session.expired`, `async_payment_failed` albo cron, gdy `now > hold_expires_at`.
2. `expired` → `confirmed`: spóźniona płatność, gdy slot nadal wolny (inaczej zwrot, status zostaje `expired`).
3. `scheduled` → `confirmed`: udane obciążenie karty lub opłacony link Checkout. `scheduled` → `expired`: brak płatności 24 h przed lekcją. `scheduled` → `cancelled`: odwołanie serii przez którąkolwiek stronę (bez zwrotu, bo nic nie zapłacono).
4. `confirmed` → `cancelled`: odwołanie ucznia ponad W przed, odwołanie przez korepetytora, auto-odrzucenie przy ręcznej akceptacji. Wywołuje Stripe refund (lub zwrot kredytu do pakietu, `lessons_used - 1`).
5. `confirmed` → `completed`: korepetytor klika „Odbyła się” albo cron 24 h po `ends_at`. Też: późne odwołanie ucznia (`completion_reason = late_cancel`) i nieobecność ucznia (`completion_reason = student_no_show`).
6. `completed` → `disputed`: uczeń zgłasza problem w ciągu 48 h od `ends_at` (lub od późnego odwołania).
7. `completed` → `paid_out`: cron, gdy minęło 48 h od `ends_at` i brak sporu. Wywołuje Stripe Transfer do konta korepetytora. Dla lekcji bez kwoty (`tutor_net = 0`, np. darmowa próbna) — przejście bez transferu.
8. `disputed` → `paid_out` (wypłata w całości albo częściowy zwrot: wiersz w `refunds` + transfer reszty), `refunded` (pełny zwrot) albo `cancelled` (potwierdzona nieobecność korepetytora, pełny zwrot): decyzja admina.

Każde przejście zapisuje wiersz w `lesson_events` (kto, kiedy, z jakiego statusu, na jaki, powód). Przejścia realizuje jedna funkcja SQL `transition_lesson(lesson_id, to_status, actor_id, reason)` (security definer, wykonywalna tylko przez service role), która sprawdza dozwolone przejście, blokuje wiersz (`FOR UPDATE`) i zapisuje zdarzenie w tej samej transakcji.

## Model płatności i cennik

Rodzic zawsze płaci dokładnie cenę z profilu, z góry. Platforma pobiera swoją opłatę z kwoty korepetytora, a pieniądze trafiają do niego po lekcji.

**Plany korepetytora** (ceny brutto, wartości w tabeli `settings`, żeby dało się je zmienić bez deployu)

|  | Free | Pro |
| --- | --- | --- |
| Abonament | 0 zł | 99 zł/mies. (karta, Stripe Billing) |
| Prowizja od lekcji z uczniem z marketplace (`source = marketplace`) | 15% | 2,5% + 1 zł (opłata transakcyjna) |
| Opłata za lekcje z własnym uczniem (`source = own`) | 3% + 1 zł | 2,5% + 1 zł |
| Limit lekcji w miesiącu | brak (opcja: `free_monthly_lesson_cap`, np. 5) | brak |
| Wyróżnienie w wynikach | nie | tak |
| Pakiety, lekcje cykliczne, raporty dla rodziców | tak | tak |

„Opłata transakcyjna” = procent + stała kwota, tak dobrane, żeby pokryć najdroższą metodę (karta EEA w Stripe PL: ok. 1,5% + 1 zł) oraz koszty Connect (opłata za aktywne konto i za wypłatę — **sprawdzić aktualny cennik Stripe Connect dla PL przed M4** i w razie potrzeby podnieść wartości w `settings`). Dzięki składnikowi stałemu platforma nie dopłaca do tanich lekcji płaconych kartą.

Dlaczego domyślnie bez limitu 5 lekcji: limit wypycha 6. lekcję i kolejne poza aplikację (BLIK prywatnie). Lepiej, żeby Free było droższe za lekcję, a nie zablokowane. Limit zostaje jako przełącznik w konfiguracji do testów A/B.

**Przykład: lekcja 80 zł**

| Scenariusz | Rodzic płaci | Opłata platformy | Korepetytor dostaje | Koszt Stripe (karta) | Zostaje platformie |
| --- | --- | --- | --- | --- | --- |
| Free, uczeń z marketplace | 80,00 zł | 12,00 zł (15%) | 68,00 zł | 2,20 zł | 9,80 zł |
| Free, własny uczeń | 80,00 zł | 3,40 zł (3% + 1 zł) | 76,60 zł | 2,20 zł | 1,20 zł |
| Pro, dowolny uczeń | 80,00 zł | 3,00 zł (2,5% + 1 zł) | 77,00 zł | 2,20 zł | 0,80 zł |

Pro opłaca się od ok. **11 lekcji miesięcznie po 80 zł z uczniami z marketplace** (99 zł / (12,00 zł − 3,00 zł) = 11; przy lekcjach po 100 zł od ok. 8,5). Zarobek platformy na Pro to abonament, a nie prowizja.

**Produkty płatnicze**

1. **Pojedyncza lekcja:** jedna płatność przy rezerwacji.
2. **Lekcja próbna:** cena ustalana przez korepetytora (0 do 100% ceny). Przy 0 zł brak płatności (ścieżka bez Stripe, patrz Rezerwacja pkt 6), limit 1 darmowej próbnej na parę uczeń + korepetytor.
3. **Pakiet 4 lub 8 lekcji:** rabat ustala korepetytor (domyślnie 5% i 10%), ważny 60 dni, niewykorzystane lekcje po terminie: zwrot proporcjonalny. Każda odbyta lekcja z pakietu uwalnia 1/N kwoty do korepetytora.
4. **Seria cotygodniowa:** (a) płatność z góry za całą serię albo (b) automatyczne obciążenie zapisanej karty 72 h przed każdą lekcją (lekcje czekają w statusie `scheduled`). Użytkownicy BLIK dostają w wariancie (b) link do płatności e-mailem 72 h przed; brak płatności 24 h przed zwalnia termin (`scheduled` → `expired`).
5. **Abonament Pro:** Stripe Billing, karta, odnowienie miesięczne, anulowanie na koniec okresu.

**Czas wypłaty:** transfer do korepetytora 48 h po lekcji (okno sporu), potem standardowa wypłata Stripe na konto bankowe. Pieniądze z pakietów nigdy nie leżą dłużej niż 60 dni + 48 h.

## Integracja płatności: Stripe Connect

Model Stripe: **Connect Express + „separate charges and transfers”**. Rodzic płaci platformie, Stripe trzyma środki, a po lekcji robimy Transfer netto na konto Express korepetytora. Wszystkie kwoty w groszach jako `integer`, nigdy float. Cały kod Stripe żyje w Next.js (`src/lib/stripe/*`, route handlers `/api/stripe/*` i `/api/cron/*`).

**1. Konfiguracja (jednorazowo)**

1. Konto Stripe (Polska), tryb testowy. Dashboard: włączyć Connect (typ Express), w Payment methods włączyć BLIK, Przelewy24, karty, Apple Pay, Google Pay.
2. Produkt „Korkuj Pro”, cena 99 PLN miesięcznie, ID do `STRIPE_PRO_PRICE_ID`.
3. Zmienne środowiskowe: `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRO_PRICE_ID`, `NEXT_PUBLIC_APP_URL`, `SUPABASE_SERVICE_ROLE_KEY` (tylko serwer), `CRON_SECRET` (tylko serwer).
4. Lokalnie: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.

**2. Onboarding korepetytora do wypłat** (`POST /api/stripe/connect/onboard`)

1. Jeśli brak `tutors.stripe_account_id`: `stripe.accounts.create({ type: 'express', country: 'PL', email, business_type: 'individual', capabilities: { transfers: { requested: true } }, business_profile: { mcc: '8299', product_description: 'Korepetycje' } })`. Zapisać ID.
2. `stripe.accountLinks.create({ account, type: 'account_onboarding', refresh_url: APP_URL + '/tutor/wyplaty?refresh=1', return_url: APP_URL + '/tutor/wyplaty?done=1' })` i przekierowanie.
3. Webhook `account.updated`: zapisać `payouts_enabled`, `details_submitted`, `requirements.currently_due`. Profil widoczny w wyszukiwarce dopiero przy `payouts_enabled = true`.
4. Przycisk „Panel wypłat”: `stripe.accounts.createLoginLink(accountId)`.

**3. Płatność za rezerwację** (`POST /api/checkout`)

1. Serwer liczy cenę z bazy (nigdy z frontendu), tworzy lekcje `held` i rekord `payments` (status `pending`).
2. `stripe.checkout.sessions.create({ mode: 'payment', currency: 'pln', customer, line_items: [{ price_data: { currency: 'pln', unit_amount, product_data: { name } }, quantity: 1 }], payment_intent_data: { transfer_group: 'booking_' + bookingId, metadata: { booking_id }, setup_future_usage: seria z kartą ? 'off_session' : undefined }, metadata: { booking_id, lesson_ids }, expires_at: now + 30 min, success_url, cancel_url })`.
3. **Uwaga:** Stripe Checkout wymaga `expires_at` co najmniej 30 minut od utworzenia, dlatego blokada `held` trwa 35 min (5 min zapasu ponad sesję).
4. Klient `customer` tworzony raz na płacącego (`profiles.stripe_customer_id`).

**4. Webhooki** (`POST /api/stripe/webhook`, surowe body, weryfikacja podpisu `stripe.webhooks.constructEvent`)

| Zdarzenie | Akcja w bazie |
| --- | --- |
| `checkout.session.completed` z `payment_status = paid` | lekcje `held` → `confirmed` (lub `expired` → `confirmed` / zwrot, patrz „Spóźniona płatność”), `payments.status = succeeded`, zapisać `payment_intent` i `charge_id`, e-maile |
| `checkout.session.completed` z `payment_status = unpaid` | przedłużyć `hold_expires_at` o `async_payment_hold_h`, czekać na wynik |
| `checkout.session.async_payment_succeeded` / `_failed` | jak wyżej / lekcje na `expired`, `payments.status = failed` |
| `checkout.session.expired` | lekcje `held` na `expired` |
| `charge.refunded` | uzupełnić `refunds`, status płatności `refunded` / `partially_refunded` |
| `charge.dispute.created` | flaga w panelu admina (chargeback kartą) |
| `account.updated` | status wypłat korepetytora |
| `customer.subscription.created` / `updated` / `deleted` | `tutors.plan` = `pro` / `free`, `plan_renews_at` |
| `invoice.payment_failed` | e-mail do korepetytora, 7 dni łaski, potem `free` |

Idempotencja: tabela `stripe_events (id text primary key)`; jeśli `event.id` już jest, zwróć 200 i nic nie rób. Webhooki mogą przyjść w dowolnej kolejności — każdy handler sprawdza bieżący status lekcji, a nie zakłada poprzedniego zdarzenia.

**5. Podział kwoty** (funkcja `computeSplit(priceGrosze, plan, source, settings)`)

Stawki z `settings`: `rate_bps` (punkty bazowe) i `fixed_grosze` dla trzech przypadków — Free + marketplace (1500 bps, 0 gr), Free + own (300 bps, 100 gr), Pro (250 bps, 100 gr). `platformFee = min(price, Math.round(price * rate_bps / 10000) + fixed)`, `tutorNet = price - platformFee`. Zapisać oba pola na lekcji w momencie płatności (zmiana planu później nie zmienia już opłaconych lekcji). Dla ceny 0 zł: `platformFee = 0`, `tutorNet = 0`.

**6. Wypłata po lekcji** (endpoint `POST /api/cron/release-payouts`, pg_cron co 15 min)

1. Wybierz lekcje `completed`, gdzie `ends_at + 48 h < now()` i brak otwartego sporu.
2. `stripe.transfers.create({ amount: tutorNet, currency: 'pln', destination: stripe_account_id, transfer_group, source_transaction: charge_id, metadata: { lesson_id } }, { idempotencyKey: 'transfer_' + lessonId })`.
3. Status `paid_out`, zapisać `transfer_id`. `source_transaction` pozwala zrobić transfer, zanim środki z BLIK/P24 się rozliczą.
4. Pakiety i serie z góry: jedna płatność, wiele transferów z tym samym `source_transaction` (suma transferów ≤ kwota płatności). `tutorNet` lekcji = (cena pakietu / N) minus opłata, ostatnia lekcja bierze resztę z zaokrągleń.

**7. Zwroty**

`stripe.refunds.create({ payment_intent, amount }, { idempotencyKey: 'refund_' + lessonId })`. Seria lub pakiet: zwrot częściowy za konkretne lekcje. Jeśli transfer już poszedł (rzadkie, tylko po decyzji admina): `stripe.transfers.createReversal(transferId, { amount })`.

**8. Lekcje cykliczne z zapisanej karty** (endpoint `POST /api/cron/charge-upcoming`, pg_cron co godzinę)

Dla lekcji `scheduled` 72 h przed startem: `stripe.paymentIntents.create({ amount, currency: 'pln', customer, payment_method, off_session: true, confirm: true, transfer_group }, { idempotencyKey: 'charge_' + lessonId })`. Sukces: `scheduled` → `confirmed`. Błąd `authentication_required` lub odmowa: e-mail z linkiem Checkout (ponownie 36 h przed); brak płatności 24 h przed: `scheduled` → `expired`, slot wraca.

**9. Abonament Pro**

`checkout.sessions.create({ mode: 'subscription', customer, line_items: [{ price: STRIPE_PRO_PRICE_ID, quantity: 1 }] })`; zarządzanie i anulowanie przez Stripe Customer Portal (`billingPortal.sessions.create`).

**10. Testy**

Karty testowe Stripe (np. 4242 4242 4242 4242), BLIK i Przelewy24 w trybie testowym wg dokumentacji Stripe, scenariusze: sukces, porzucony Checkout, płatność po wygaśnięciu blokady (slot wolny / zajęty), późne odwołanie, zwrot, spór, nieudany abonament. Każdy scenariusz jako test integracyjny z mockiem Stripe.

## Ochrona przed omijaniem platformy

Nie da się zablokować BLIK-a „do rączki”, więc robimy dwie rzeczy: utrudniamy wymianę kontaktu przed pierwszą płatnością i sprawiamy, że płacenie w aplikacji jest dla obu stron po prostu lepsze.

**Twarde mechanizmy (w prototypie)**

1. **Maskowanie w czacie** do pierwszej opłaconej lekcji w danej rozmowie (para płacący + korepetytor, flaga `conversations.contact_unlocked`, ustawiana przy pierwszej opłaconej lekcji `confirmed` dowolnego ucznia tego płacącego z tym korepetytorem): regex na numery telefonów (9 cyfr, +48, ze spacjami i myślnikami), e-maile, słowa „whatsapp”, „telegram”, „messenger”, „insta”, „napisz na”. Znalezisko zastępowane tekstem „\[kontakt ukryty do pierwszej lekcji\]”, flaga w panelu admina.
2. **Profil bez danych kontaktowych:** nazwisko skrócone do inicjału, brak telefonu i e-maila publicznie, walidacja bio pod kątem numerów i linków.
3. **Adres lekcji stacjonarnej** widoczny dopiero po opłaceniu.

**Marchewki dla korepetytora**

1. Gwarancja zapłaty i późnych odwołań: przy gotówce nie wyegzekwuje 80 zł za odwołanie godzinę przed lekcją, u nas dostaje je automatycznie.
2. Zero gonienia rodziców o przelew, pakiety opłacone z góry.
3. Ranking w wyszukiwarce rośnie z liczbą lekcji opłaconych w aplikacji.
4. Własnych uczniów może prowadzić za 3% + 1 zł (Free) lub 2,5% + 1 zł (Pro), więc omijanie oszczędza mu grosze.

**Marchewki dla rodzica**

1. Zwrot przy odwołaniu przez korepetytora i ochrona w sporze tylko w aplikacji.
2. Raporty z lekcji, historia postępów, rabat na pakiety.
3. Zweryfikowane opinie można wystawić tylko po opłaconej lekcji.

**Algorytm rankingu** (kolumna `tutors.rank_score`, przeliczana cronem co godzinę)

`rank_score = 0,35 x ocena_norm + 0,25 x lekcje_w_aplikacji_90d_norm + 0,15 x odsetek_odpowiedzi_24h + 0,10 x (1 - odsetek_odwołań) + 0,10 x kompletność_profilu + 0,05 x (plan = pro ? 1 : 0)`. Nowi korepetytorzy: bonus 0,1 przez pierwsze 30 dni (żeby w ogóle dostali uczniów).

**Superkorepetytor** (znaczek): min. 20 lekcji w 90 dni, ocena min. 4,8, odwołania poniżej 3%, odpowiedź w czacie w średnio poniżej 12 h.

## Model danych (Supabase / Postgres)

Kwoty w groszach (`integer`), czasy w `timestamptz` (UTC), statusy jako enumy Postgresa. Pola z kwotami i statusami zmienia tylko serwer (service role lub funkcje `security definer`), nigdy klient. Wymagane rozszerzenia: `btree_gist` (constraint kolizji), `pg_cron`, `pg_net`.

| Tabela | Najważniejsze kolumny | Uwagi |
| --- | --- | --- |
| `profiles` | id (= auth.users.id), role, full\_name, phone, city, stripe\_customer\_id, is\_suspended | role: parent, adult\_student, student\_minor, tutor, admin |
| `students` | id, parent\_id, user\_id (null), first\_name, level, goals, notes | profil dziecka lub dorosłego ucznia (dla ucznia dorosłego `parent_id = user_id`) |
| `tutors` | id (= profiles.id), slug, bio, education, experience, video\_url, photo\_url, city, district, lat, lng, travel\_radius\_km, address, status, plan, plan\_renews\_at, stripe\_account\_id, payouts\_enabled, details\_submitted, cancellation\_window\_h, buffer\_min, min\_notice\_h, max\_horizon\_days, slot\_step\_min, auto\_accept, trial\_price\_pct, rank\_score, rating\_avg, rating\_count, cancellation\_count, is\_verified, is\_super, vacation\_mode | status: draft, pending, active, suspended |
| `subjects` | id, name, slug, category | lista startowa: matematyka, fizyka, chemia, biologia, j. polski, angielski, niemiecki, hiszpański, informatyka, historia, geografia |
| `tutor_offerings` | id, tutor\_id, subject\_id, levels\[\], modes\[\], price\_45, price\_60, price\_90, package4\_discount\_pct, package8\_discount\_pct | cena per przedmiot |
| `availability_rules` | id, tutor\_id, weekday, start\_time, end\_time | grafik tygodniowy |
| `availability_exceptions` | id, tutor\_id, date, start\_time, end\_time, type | type: blocked, extra |
| `tutor_students` | id, tutor\_id, student\_id, source, invite\_id, first\_paid\_at | **source: marketplace lub own, decyduje o prowizji**; unique(tutor\_id, student\_id) |
| `invites` | id, tutor\_id, code (unique), email, created\_at, used\_by, used\_at | zaproszenia własnych uczniów |
| `bookings` | id, payer\_id, tutor\_id, student\_id, offering\_id, type, duration\_min, mode, series\_payment, notes, total\_amount, status | type: single, trial, series, package; series\_payment: upfront, weekly |
| `lessons` | id, booking\_id, tutor\_id, student\_id, starts\_at, ends\_at, mode, address, meeting\_url, status, completion\_reason, hold\_expires\_at, price, platform\_fee, tutor\_net, package\_purchase\_id, payment\_id, transfer\_id, cancelled\_by, cancelled\_at | `EXCLUDE USING gist (tutor_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status IN ('held','scheduled','confirmed'))` |
| `lesson_events` | id, lesson\_id, actor\_id, from\_status, to\_status, reason, created\_at | log audytu |
| `package_purchases` | id, booking\_id, student\_id, tutor\_id, lessons\_total, lessons\_used, valid\_until, amount |  |
| `payments` | id, booking\_id, payer\_id, stripe\_checkout\_session\_id, stripe\_payment\_intent\_id, stripe\_charge\_id, amount, method, status, needs\_attention | status: pending, succeeded, failed, refunded, partially\_refunded |
| `refunds` | id, payment\_id, lesson\_id, amount, stripe\_refund\_id, reason |  |
| `transfers` | id, lesson\_id, tutor\_id, amount, stripe\_transfer\_id, status |  |
| `subscriptions` | id, tutor\_id, stripe\_subscription\_id, status, current\_period\_end |  |
| `disputes` | id, lesson\_id, opened\_by, reason, description, status, resolution\_amount, admin\_id, resolved\_at | status: open, refund, partial, payout |
| `reviews` | id, lesson\_id (unique), tutor\_id, author\_id, rating, text, is\_hidden | tylko po lekcji `completed` / `paid_out` |
| `conversations` / `messages` | conv: id, tutor\_id, parent\_id, contact\_unlocked, unique(tutor\_id, parent\_id); msg: id, conversation\_id, sender\_id, body, attachments, is\_masked, created\_at | Supabase Realtime na `messages`; `parent_id` = płacący (rodzic lub uczeń dorosły) |
| `lesson_notes` | id, lesson\_id, topic, went\_well, to\_improve, homework, progress | widzi rodzic, uczeń i korepetytor |
| `lesson_private_notes` | lesson\_id, tutor\_id, body | widzi tylko korepetytor (osobna tabela zamiast kolumny, bo RLS działa na wiersze, nie kolumny) |
| `verifications` | tutor\_id, id\_verified, register\_check\_at, document\_path | dokumenty w prywatnym buckecie Storage |
| `notifications` | id, user\_id, type, payload, channel, sent\_at, read\_at |  |
| `settings` | key, value (jsonb) | stawki, okna czasowe, limity |
| `stripe_events` | id (event id), type, processed\_at | idempotencja webhooków |

**Row Level Security (skrót)**

1. Rodzic widzi i edytuje swoje `students`, widzi swoje `bookings`, `lessons`, `payments`, `lesson_notes`.
2. Korepetytor widzi lekcje, gdzie `tutor_id = auth.uid()`, swoich uczniów przez `tutor_students`, edytuje swoje `tutors`, `tutor_offerings`, `availability_*`, `lesson_notes`, `lesson_private_notes`.
3. Uczeń niepełnoletni (konto podglądu) widzi tylko lekcje i notatki swojego profilu `students` (`students.user_id = auth.uid()`).
4. Publicznie (anon): `tutors` ze statusem active, `tutor_offerings`, `subjects`, `reviews` (nieukryte), wolne sloty przez endpoint.
5. Tylko service role / funkcje `security definer`: zmiana `lessons.status`, kwot, `payments`, `transfers`, `refunds`, `stripe_events`, `settings`.
6. Admin: funkcja `is_admin()` w politykach.

## Ekrany i powiadomienia

Mobile-first: każdy ekran projektujemy najpierw na szerokość 390 px, dolna nawigacja w aplikacji, język interfejsu polski.

**Mapa ekranów (routing Next.js)**

| Ścieżka | Kto | Zawartość |
| --- | --- | --- |
| `/` | wszyscy | wyszukiwarka (przedmiot + miasto), jak to działa, CTA „Zostań korepetytorem” |
| `/logowanie`, `/rejestracja` | wszyscy | logowanie, rejestracja z wyborem typu konta |
| `/szukaj` | wszyscy | wyniki z filtrami, sortowanie, paginacja |
| `/korepetytor/[slug]` | wszyscy | profil publiczny, cennik, kalendarz, opinie, przycisk rezerwacji |
| `/korepetycje/[przedmiot]/[miasto]` (+ opcjonalnie `/[dzielnica]`) | wszyscy | strony SEO z listą korepetytorów |
| `/rezerwacja/[tutorSlug]` | zalogowany rodzic/uczeń | kreator: przedmiot, dziecko, typ, termin, podsumowanie, płatność |
| `/rezerwacja/sukces` | rodzic | potwierdzenie + plik .ics |
| `/panel` | rodzic | nadchodzące lekcje, dzieci, pakiety |
| `/panel/lekcje/[id]` | rodzic | szczegóły, link online, odwołanie, przeniesienie, notatka, opinia, zgłoszenie |
| `/panel/dzieci` | rodzic | profile uczniów |
| `/panel/platnosci` | rodzic | historia, potwierdzenia PDF |
| `/wiadomosci` | rodzic, korepetytor | lista rozmów + czat |
| `/tutor` | korepetytor | pulpit |
| `/tutor/kalendarz` | korepetytor | kalendarz, grafik, wyjątki |
| `/tutor/uczniowie` | korepetytor | CRM + zaproszenia (link, QR) |
| `/tutor/lekcje/[id]` | korepetytor | oznaczenie odbycia, notatka |
| `/tutor/profil` | korepetytor | edycja profilu i cennika |
| `/tutor/finanse` | korepetytor | zarobki, wypłaty, eksport CSV, licznik limitu |
| `/tutor/wyplaty` | korepetytor | status Stripe Connect, podłączenie konta (też `return_url` / `refresh_url` onboardingu) |
| `/tutor/plan` | korepetytor | Free / Pro, portal Stripe |
| `/onboarding/tutor` | korepetytor | kreator 5 kroków |
| `/z/[kod]` | własny uczeń | strona zaproszenia, rejestracja z `source = own` |
| `/admin/*` | admin | użytkownicy, weryfikacja, lekcje, spory, płatności, moderacja, ustawienia, statystyki |

**Powiadomienia (e-mail w prototypie; push i SMS później)**

| Zdarzenie | Do kogo | Kiedy |
| --- | --- | --- |
| Rezerwacja opłacona | rodzic + korepetytor | od razu, z plikiem .ics |
| Przypomnienie o lekcji | rodzic + korepetytor | 24 h i 1 h przed |
| Prośba o płatność za kolejną lekcję serii (BLIK) | rodzic | 72 h przed, ponownie 36 h przed |
| Odwołanie / przeniesienie | druga strona | od razu |
| Spóźniona płatność zwrócona (slot zajęty) | płacący | od razu |
| Oznacz lekcję i dodaj notatkę | korepetytor | 1 h po końcu lekcji |
| Notatka z lekcji dostępna | rodzic | po zapisaniu notatki |
| Prośba o opinię | rodzic | 2 h po lekcji (tylko po 1., 3. i co 10. lekcji z danym korepetytorem) |
| Wypłata wysłana | korepetytor | po transferze |
| Nowa wiadomość | odbiorca | jeśli nieprzeczytana po 10 min |
| Pakiet się kończy | rodzic | 1 lekcja do końca lub 7 dni przed wygaśnięciem |
| Problem z płatnością Pro | korepetytor | przy `invoice.payment_failed` |
| Nowy spór | admin | od razu |

## Prawo, bezpieczeństwo, RODO

Prototyp w trybie testowym może powstać bez prawnika, ale przed pierwszą prawdziwą płatnością potrzebne są spółka, regulamin i konsultacja punktów oznaczonych „do potwierdzenia”.

**Małoletni (najważniejsze)**

1. Konto płacące i rezerwujące zawsze należy do dorosłego; dziecko ma tylko konto podglądu, zakładane z zaproszenia rodzica.
2. Minimalne dane dziecka: imię i poziom nauki, bez nazwiska, daty urodzenia i zdjęcia.
3. Czat prowadzi rodzic, nie dziecko. Korepetytor nie widzi kontaktu do dziecka.
4. Znaczek „Zweryfikowany”: potwierdzenie tożsamości + sprawdzenie w Rejestrze Sprawców Przestępstw na Tle Seksualnym / zaświadczenie o niekaralności. **Do potwierdzenia:** czy ustawa o ochronie małoletnich nakłada ten obowiązek na platformę (a nie tylko daje znaczek).
5. Zgłaszanie niepokojących wiadomości jednym kliknięciem, priorytet w panelu admina.

**Prawo konsumenckie i podatki**

1. Rezerwacja online to umowa zawarta na odległość (14 dni na odstąpienie). Przy rezerwacji checkbox: żądanie rozpoczęcia usługi przed upływem terminu + informacja o utracie prawa po wykonaniu. **Do potwierdzenia** przez prawnika.
2. Korepetytorzy bez firmy (działalność nierejestrowana) sami rozliczają podatek; aplikacja daje eksport CSV i licznik limitu, ale nie doradza podatkowo.
3. DAC7: platforma raportuje roczne przychody sprzedawców do urzędu skarbowego, więc zbieramy PESEL / NIP i adres przy przekroczeniu progów. **Do potwierdzenia** szczegóły.
4. Platforma wystawia korepetytorom faktury za prowizję i abonament Pro (w prototypie tylko potwierdzenie; faktury później przez Fakturownię / inFakt).
5. Płatności wyłącznie przez Stripe jako licencjonowaną instytucję; nie trzymamy środków na własnym koncie.

**RODO**

Polityka prywatności, zgody marketingowe osobno, prawo do eksportu i usunięcia konta (soft delete + anonimizacja po 30 dniach, dane płatności trzymane tyle, ile wymaga prawo podatkowe), dokumenty weryfikacyjne w prywatnym buckecie z dostępem tylko dla admina, logi dostępu do dokumentów.

**Bezpieczeństwo techniczne**

1. RLS włączone na każdej tabeli; `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY` i `CRON_SECRET` tylko w kodzie serwerowym (`server-only`).
2. Ceny i kwoty zawsze liczone na serwerze z bazy.
3. Weryfikacja podpisu webhooków Stripe, idempotencja przez `stripe_events` i `idempotencyKey`.
4. Endpointy `/api/cron/*` odrzucają żądania bez poprawnego `CRON_SECRET`.
5. Rate limiting na logowanie, czat, tworzenie rezerwacji (np. Upstash).
6. Walidacja wejścia (Zod) na każdym endpoincie, ochrona przed XSS w bio i czacie.

## Plan budowy i prompt dla Claude Code

Buduj w 8 etapach, każdy kończy się działającą wersją i testami. Claude Code dostaje cały ten dokument jako `SPEC.md` w repo i jeden etap na raz.

| Etap | Zakres | Gotowe, gdy |
| --- | --- | --- |
| M1 Fundament | Next.js + Tailwind + shadcn, Supabase, migracje wszystkich tabel, enumy, RLS, `transition_lesson`, seed (11 przedmiotów, 20 fikcyjnych korepetytorów w Warszawie, 5 rodziców, admin) | `supabase db reset` stawia bazę, logowanie działa dla 3 ról |
| M2 Profile i wyszukiwarka | onboarding korepetytora (bez Stripe), profil publiczny, `/szukaj` z filtrami, strony SEO | rodzic znajduje korepetytora po przedmiocie, mieście i cenie |
| M3 Kalendarz | grafik, wyjątki, `getAvailableSlots`, widok slotów na profilu, constraint kolizji | brak możliwości podwójnej rezerwacji (test) |
| M4 Płatności | Stripe Connect onboarding, Checkout, webhooki, `held` / `confirmed` / `expired`, spóźniona płatność, `computeSplit` | pełna rezerwacja BLIK/kartą w trybie testowym, lekcja `confirmed` |
| M5 Po lekcji | odwołania wg tabeli, zwroty, oznaczanie odbycia, auto-completion, `release-payouts`, spory | wszystkie przejścia statusów z sekcji Cykl życia mają testy |
| M6 Pakiety i serie | pakiety 4/8, serie cotygodniowe (`scheduled`), `charge-upcoming`, abonament Pro + Customer Portal | 8-lekcyjny pakiet wypłaca 8 transferów |
| M7 Czat, notatki, opinie | Realtime czat z maskowaniem, notatki, opinie, powiadomienia e-mail, ranking | numer telefonu w czacie jest ukryty przed 1. lekcją |
| M8 Admin i dopracowanie | panel admina, statystyki, ustawienia, mobile polish, deploy Vercel | demo end-to-end na produkcyjnym URL w trybie testowym |

**Prompt startowy (wklej do Claude Code razem z plikiem SPEC.md)**

```markdown
Budujemy prototyp aplikacji "Korkuj" (Booksy dla korepetytorów, rynek polski).
Pełna specyfikacja jest w pliku SPEC.md w katalogu głównym. Przeczytaj ją całą, zanim zaczniesz.

Zasady:
- Stack: Next.js (App Router, TypeScript, server actions + route handlers, wersja przypięta w package.json), Tailwind, shadcn/ui, Supabase (Postgres, Auth, RLS, Storage, Realtime, pg_cron + pg_net), Stripe (Connect Express, Checkout, Billing), Resend. Cała logika serwerowa w Next.js; crony to pg_cron wołający /api/cron/* z CRON_SECRET.
- Interfejs po polsku, mobile-first (390 px), czas Europe/Warsaw, kwoty w groszach jako integer.
- Statusy lekcji i kwoty zmienia wyłącznie serwer, przez funkcję transition_lesson. Każde przejście statusu zapisuj w lesson_events.
- Stripe tylko w trybie testowym. Webhooki z weryfikacją podpisu i idempotencją (tabela stripe_events).
- Wszystkie wartości biznesowe (prowizje, okna czasowe) czytaj z tabeli settings, nie hardkoduj.
- Pisz testy (Vitest) dla computeSplit, generowania slotów, zasad odwołań i każdego przejścia statusów.
- Pracuj etapami M1 do M8 z sekcji "Plan budowy". Teraz zrób tylko M1. Na końcu etapu: podsumuj, co powstało, jak to uruchomić lokalnie i co jest do zrobienia w następnym etapie.
- Jeśli coś w SPEC.md jest niejasne albo sprzeczne, zapytaj mnie, zanim zgadniesz.
```

**Kolejne prompty:** „Zrób etap M2 wg SPEC.md”, potem M3 i tak dalej. Po M4 przetestuj płatność ręcznie z `stripe listen`, zanim pójdziesz dalej.

## Zmiany w wersji 1.1

1. Nowy status `scheduled` dla lekcji serii płaconej co tydzień; blokuje kalendarz razem z `held` i `confirmed` (constraint + algorytm slotów).
2. Nowy status `cancelled` dla odwołań przed lekcją; `refunded` zarezerwowany dla pełnego zwrotu po odbyciu (decyzja admina w sporze). Lekcja ma teraz 9 statusów, tabela w sekcji Cykl życia.
3. Blokada `held` = 35 min (sesja Checkout 30 min + 5 min zapasu); przy płatności asynchronicznej blokada przedłużana; reguła dla spóźnionej płatności (`expired` → `confirmed` albo automatyczny zwrot).
4. Opłaty `own` i Pro mają składnik stały (+1 zł), żeby pokryć koszt karty; przeliczone przykłady i próg opłacalności Pro. Stawki w `settings` jako punkty bazowe (integer).
5. Ścieżka wypłat ujednolicona: `/tutor/wyplaty` (także w `return_url` / `refresh_url` Stripe).
6. Wymagane rozszerzenie `btree_gist` (i `pg_cron`, `pg_net`).
7. Darmowa lekcja próbna i lekcja z pakietu: ścieżka bez Stripe, od razu `confirmed`.
8. `contact_unlocked` przeniesione z `tutor_students` na `conversations` (per para płacący + korepetytor).
9. Wersja Next.js nie jest na sztywno „15” — bieżąca stabilna, przypięta w `package.json`.
10. Cała logika serwerowa (w tym Stripe i crony) w Next.js; brak Supabase Edge Functions. pg_cron woła `/api/cron/*` przez pg_net z `CRON_SECRET`.
11. Funkcja SQL `transition_lesson` jako jedyne miejsce zmiany statusu; tabela `invites`; `bookings.payer_id` zamiast `parent_id`; RLS dla konta podglądu dziecka; prywatne notatki w osobnej tabeli `lesson_private_notes`.
