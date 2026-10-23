# Teksty interfejsu — do redakcji

Wszystkie stałe napisy aplikacji (bez treści wpisywanych przez użytkowników). Liczba tekstów: 1620.

## Instrukcja dla redaktora

- Popraw polszczyznę tak, żeby brzmiała naturalnie, prosto i przyjaźnie (zwracamy się do użytkownika na „Ty”). Zostaw sens.
- **Nie zmieniaj ID** (T0001…) ani kolejności. Oddaj listę w tym samym formacie: `ID | nowy tekst`.
- Fragmenty w nawiasach klamrowych, np. `{formatPLN(amount)}` albo `{tutor.display_name}`, to wartości wstawiane przez program (kwota, imię, data). Zostaw je dokładnie tak, jak są — możesz je tylko przesunąć w zdaniu.
- `{BRAND_NAME}` to nazwa aplikacji (obecnie „Korki”, może się zmienić) — nie wpisuj nazwy na sztywno.
- Aplikacja: rezerwacja i opłacanie korepetycji online (rodzice, uczniowie 18+, korepetytorzy, admin). Ton: prosty, konkretny, bez żargonu i bez kalek z angielskiego.
- Kolumna „kontekst” pokazuje całe zdanie, gdy tekst jest pocięty przez link lub pogrubienie (części w `[…]` to osobne elementy, np. link).
- Jeśli tekst jest dobry — pomiń go (oddaj tylko zmienione ID).
- Teksty w e-mailach, komunikatach błędów i etykietach dla czytników ekranu też są widoczne dla ludzi — popraw je tak samo.

## Strony publiczne (główna, wyszukiwarka, profil, SEO, zaproszenie)

### `src/app/korepetycje/[przedmiot]/[miasto]/[[...dzielnica]]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0472 | napis | Korepetycje z {subjectGenitive} {city.locative}{district ? `, ${district.name}` : ""} |  |
| T0473 | etykieta | Nie znaleziono |  |
| T0474 | etykieta | Sprawdzeni korepetytorzy: {subject.name.toLowerCase()} {city.locative}{district ? ` (${district.name})` : ""}. Opinie po opłaconych lekcjach, rezerwacja i płatność BLIK online. |  |
| T0475 | etykieta dla czytnika ekranu | Okruszki |  |
| T0476 | tekst | Korepetycje |  |
| T0477 | tekst | · opinie tylko po opłaconych lekcjach · płatność BLIK, Przelewy24 lub kartą | {tutorsCount(total)} · opinie tylko po opłaconych lekcjach · płatność BLIK, Przelewy24 lub kartą |
| T0478 | tekst | Więcej filtrów: cena, dni, poziom |  |
| T0479 | tekst | Zobacz całe miasto: | Zobacz całe miasto: {city.name} |
| T0480 | napis | Spróbuj lekcji online. Korepetytor może być z innego miasta. |  |
| T0481 | napis | {subject.name} w dzielnicach |  |
| T0482 | napis | Inne przedmioty {city.locative} |  |

### `src/app/korepetytor/[slug]/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0483 | napis | use server |  |
| T0484 | komunikat błędu | Zaloguj się, żeby zgłosić opinię. |  |
| T0485 | komunikat błędu | Konto zawieszone. |  |
| T0486 | komunikat błędu | Nie znaleziono opinii. |  |
| T0487 | komunikat błędu | Nie możesz zgłosić tej opinii. |  |
| T0488 | komunikat | Dziękujemy, sprawdzimy tę opinię. |  |

### `src/app/korepetytor/[slug]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0489 | etykieta | Nie znaleziono korepetytora |  |
| T0490 | etykieta | {tutor.display_name}, korepetycje: {subjects}{place ? `, ${place}` : ""} |  |
| T0491 | napis | Korepetycje: {subjects}. Rezerwacja i płatność online. |  |
| T0492 | tekst | Zaproszenie przyjęte. | Zaproszenie przyjęte.{zaproszenie === "own" ? " Jako uczeń z z} Wybierz termin pierwszej lekcji poniżej. |
| T0493 | napis | Jako uczeń z zaproszenia płacisz niższą opłatę platformy. |  |
| T0494 | tekst | Wybierz termin pierwszej lekcji poniżej. | Zaproszenie przyjęte.{zaproszenie === "own" ? " Jako uczeń z z} Wybierz termin pierwszej lekcji poniżej. |
| T0495 | tekst | Zweryfikowany | […] Zweryfikowany |
| T0496 | tekst | Superkorepetytor | […] Superkorepetytor |
| T0497 | napis | · dojazd do {tutor.travel_radius_km} km |  |
| T0498 | podpowiedź | O mnie |  |
| T0499 | podpowiedź | Wykształcenie i doświadczenie |  |
| T0500 | tekst | Wykształcenie |  |
| T0501 | tekst | Doświadczenie |  |
| T0502 | podpowiedź | Wideo powitalne |  |
| T0503 | napis | Wideo: {name} |  |
| T0504 | podpowiedź | Cennik |  |
| T0505 | podpowiedź | Wolne terminy |  |
| T0506 | tekst | Korepetytor nie dodał jeszcze grafiku. |  |
| T0507 | podpowiedź | Opinie |  |
| T0508 | tekst | Nie ma jeszcze opinii. Opinię może wystawić tylko osoba, która odbyła i opłaciła lekcję. |  |
| T0509 | napis | {r.rating} na 5 |  |
| T0510 | tekst | Cena za 60 min |  |
| T0511 | tekst | Bezpłatne odwołanie do | […] Bezpłatne odwołanie do {tutor.cancellation_window_h} h przed lekcją. Później lekcja przepada. |
| T0512 | tekst | h przed lekcją. Później lekcja przepada. | […] Bezpłatne odwołanie do {tutor.cancellation_window_h} h przed lekcją. Później lekcja przepada. |
| T0513 | tekst | Wybierz termin |  |
| T0514 | tekst | Napisz wiadomość | […] Napisz wiadomość |
| T0515 | tekst | Płacisz z góry BLIK-iem, przelewem albo kartą. Korepetytor dostaje pieniądze dopiero po lekcji. |  |
| T0516 | tekst | min · | {p.minutes} min · [{formatPLN(p.price)}] |
| T0517 | tekst | Pakiet 4 lekcji − | Pakiet 4 lekcji −{o.package4_discount_pct}%, pakiet 8 lekcji −{o.package8_discount_pct}% (60 min: 8 × {formatPLN(Math.round((base60 * (100 - o.}) {trialPct != null && trialPct > 0 && ` · } |
| T0518 | tekst | %, pakiet 8 lekcji − | Pakiet 4 lekcji −{o.package4_discount_pct}%, pakiet 8 lekcji −{o.package8_discount_pct}% (60 min: 8 × {formatPLN(Math.round((base60 * (100 - o.}) {trialPct != null && trialPct > 0 && ` · } |
| T0519 | tekst | % (60 min: 8 × | Pakiet 4 lekcji −{o.package4_discount_pct}%, pakiet 8 lekcji −{o.package8_discount_pct}% (60 min: 8 × {formatPLN(Math.round((base60 * (100 - o.}) {trialPct != null && trialPct > 0 && ` · } |
| T0520 | napis | · lekcja próbna {formatPLN(Math.round((base60 * trialPct) / 100))} |  |

### `src/app/korepetytor/[slug]/review-report.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0521 | napis | use client |  |
| T0522 | tekst | zgłoś | […] zgłoś |

### `src/app/korepetytor/[slug]/slot-picker.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0523 | napis | use client |  |
| T0524 | etykieta dla czytnika ekranu | Długość lekcji |  |
| T0525 | etykieta dla czytnika ekranu | Poprzedni tydzień |  |
| T0526 | etykieta dla czytnika ekranu | Następny tydzień |  |
| T0527 | tekst | Nie udało się pobrać terminów. Spróbuj ponownie. |  |
| T0528 | tekst | W tym tygodniu nie ma wolnych terminów. Sprawdź następny. |  |
| T0529 | tekst | Zarezerwuj ten termin |  |

### `src/app/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0671 | etykieta | Znajdź |  |
| T0672 | etykieta | Szukaj po przedmiocie, poziomie, mieście i cenie. Opinie wystawiają tylko osoby po opłaconej lekcji. |  |
| T0673 | etykieta | Zarezerwuj |  |
| T0674 | etykieta | Wybierz wolny termin w kalendarzu korepetytora. Bez dzwonienia i pisania. |  |
| T0675 | etykieta | Zapłać |  |
| T0676 | etykieta | BLIK, Przelewy24 albo karta. Korepetytor dostaje pieniądze dopiero po lekcji. |  |
| T0677 | tekst | Znajdź korepetytora | Znajdź korepetytora […] i umów lekcję online. |
| T0678 | tekst | i umów lekcję online. | Znajdź korepetytora […] i umów lekcję online. |
| T0679 | tekst | Sprawdzeni korepetytorzy, wolne terminy od ręki i płatność BLIK-iem. Przypomnimy Ci o lekcji, a gdy korepetytor ją odwoła, oddamy pieniądze. |  |
| T0680 | etykieta dla czytnika ekranu | Przedmiot |  |
| T0681 | tekst | Przedmiot |  |
| T0682 | etykieta dla czytnika ekranu | Miasto |  |
| T0683 | tekst | Miasto albo online |  |
| T0684 | tekst | Szukaj |  |
| T0685 | etykieta dla czytnika ekranu | Popularne |  |
| T0686 | tekst | w Warszawie | {s.name} w Warszawie |
| T0687 | etykieta dla czytnika ekranu | Jak to działa |  |
| T0688 | tekst | Krok | Krok {i + 1} |
| T0689 | tekst | Uczysz? Dołącz do nas |  |
| T0690 | tekst | Kalendarz, przypomnienia dla uczniów i pewna wypłata. Płacimy Ci także za lekcje odwołane w ostatniej chwili. |  |
| T0691 | tekst | Zostań korepetytorem |  |

### `src/app/szukaj/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0941 | etykieta | Szukaj korepetytora |  |
| T0942 | etykieta dla czytnika ekranu | Filtry |  |

### `src/app/szukaj/search-filters.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0943 | napis | use client |  |
| T0944 | tekst | Filtry | […] Filtry{activeCount > 0 ? ` (${activeCount})` : } |
| T0945 | etykieta | Przedmiot |  |
| T0946 | tekst | Wszystkie |  |
| T0947 | etykieta | Poziom |  |
| T0948 | tekst | Dowolny |  |
| T0949 | etykieta | Forma zajęć |  |
| T0950 | tekst | Dowolna |  |
| T0951 | etykieta | Miasto |  |
| T0952 | tekst | Dowolne |  |
| T0953 | etykieta | Dzielnica |  |
| T0954 | tekst | Cała | Cała {city.name} |
| T0955 | etykieta | W promieniu |  |
| T0956 | tekst | Tylko to miejsce |  |
| T0957 | napis | Cena za 60 min: {price >= PRICE_MAX ? "bez limitu" : `do ${price} zł`} |  |
| T0958 | tekst | Dni |  |
| T0959 | tekst | Pora dnia |  |
| T0960 | etykieta | Minimalna ocena |  |
| T0961 | tekst | Dowolna |  |
| T0962 | tekst | Tylko zweryfikowani | […] Tylko zweryfikowani |
| T0963 | tekst | Lekcja próbna dostępna | […] Lekcja próbna dostępna |
| T0964 | tekst | Pokaż wyniki |  |
| T0965 | tekst | Wyczyść |  |

### `src/app/szukaj/sort-select.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0966 | napis | use client |  |
| T0967 | etykieta dla czytnika ekranu | Sortowanie |  |

### `src/app/z/[kod]/accept-form.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1285 | napis | use client |  |
| T1286 | tekst | Kto będzie się uczył? |  |
| T1287 | tekst | Imię ucznia |  |
| T1288 | tekst | Wystarczy imię. Nie podawaj nazwiska ani daty urodzenia. |  |
| T1289 | tekst | Poziom |  |
| T1290 | tekst | Wybierz… |  |
| T1291 | napis | Zapisywanie… |  |
| T1292 | napis | Przyjmij zaproszenie |  |

### `src/app/z/[kod]/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1293 | napis | use server |  |
| T1294 | komunikat błędu | Podaj imię ucznia. |  |
| T1295 | komunikat błędu | Wybierz poziom. |  |
| T1296 | etykieta | Ten link został już wykorzystany. Poproś korepetytora o nowy. |  |
| T1297 | etykieta | Nie ma takiego zaproszenia. |  |
| T1298 | etykieta | To Twoje własne zaproszenie. |  |
| T1299 | napis | Sprawdź formularz. |  |
| T1300 | komunikat błędu | Nie udało się dodać profilu ucznia. |  |
| T1301 | napis | Nie udało się przyjąć zaproszenia. |  |

### `src/app/z/[kod]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1302 | etykieta | Zaproszenie od korepetytora |  |
| T1303 | tekst | Zaproszenie nieaktywne |  |
| T1304 | tekst | Ten link został już wykorzystany albo nie istnieje. Poproś korepetytora o nowy albo znajdź go w | Ten link został już wykorzystany albo nie istnieje. Poproś korepetytora o nowy albo znajdź go w [wyszukiwarce] . |
| T1305 | tekst | Zaproszenie na lekcje od |  |
| T1306 | tekst | Lekcje rezerwujesz i opłacasz w aplikacji: BLIK-iem, kartą albo przelewem. Dostajesz przypomnienia i notatki z lekcji, a gdy korepetytor odwoła lekcję, oddajemy pieniądze. |  |
| T1307 | tekst | Załóż konto |  |
| T1308 | tekst | Mam już konto |  |
| T1309 | tekst | Zaproszenie przyjmuje konto rodzica albo ucznia 18+ (jesteś zalogowany jako | Zaproszenie przyjmuje konto rodzica albo ucznia 18+ (jesteś zalogowany jako {roleName(user.role)}). |
| T1310 | napis | konto dziecka |  |

## Logowanie, rejestracja, konto

### `src/app/(auth)/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0001 | napis | use server |  |
| T0002 | komunikat błędu | Podaj poprawny adres e-mail. |  |
| T0003 | komunikat błędu | Podaj hasło. |  |
| T0004 | napis | Najpierw potwierdź adres e-mail. Link wysłaliśmy Ci po rejestracji. |  |
| T0005 | napis | Nieprawidłowy e-mail lub hasło. |  |
| T0006 | komunikat | Jeśli masz u nas konto, wysłaliśmy link do logowania. Sprawdź skrzynkę. |  |
| T0007 | komunikat błędu | Wybierz typ konta. |  |
| T0008 | komunikat błędu | Podaj imię i nazwisko. |  |
| T0009 | komunikat błędu | Imię i nazwisko są za długie. |  |
| T0010 | komunikat błędu | Hasło musi mieć co najmniej 8 znaków. |  |
| T0011 | komunikat błędu | Potwierdź, że masz 18 lat i akceptujesz regulamin. |  |
| T0012 | komunikat błędu | To hasło jest za słabe. Wybierz dłuższe albo trudniejsze do odgadnięcia. |  |
| T0013 | komunikat błędu | Nie udało się założyć konta. Spróbuj ponownie za chwilę. |  |
| T0014 | komunikat | Sprawdź skrzynkę. Kliknij link w e-mailu, żeby dokończyć rejestrację. |  |

### `src/app/(auth)/logowanie/login-forms.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0015 | napis | use client |  |
| T0016 | tekst | Kontynuuj z Google |  |
| T0017 | tekst | albo przez e-mail |  |
| T0018 | tekst | Hasło |  |
| T0019 | napis | Logowanie… |  |
| T0020 | napis | Zaloguj się |  |
| T0021 | tekst | Zaloguj się linkiem z e-maila |  |
| T0022 | napis | Wysyłanie… |  |
| T0023 | napis | Wyślij link do logowania |  |
| T0024 | tekst | Zaloguj się hasłem |  |

### `src/app/(auth)/logowanie/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0025 | etykieta | Logowanie |  |
| T0026 | etykieta | Link do logowania wygasł albo został już użyty. Spróbuj jeszcze raz. |  |
| T0027 | etykieta | Nie udało się zalogować przez Google. Spróbuj jeszcze raz. |  |
| T0028 | tekst | Zaloguj się |  |
| T0029 | tekst | Nie masz konta? | Nie masz konta? [Zarejestruj się] |
| T0030 | tekst | Zarejestruj się |  |

### `src/app/(auth)/rejestracja/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0031 | etykieta | Rejestracja |  |
| T0032 | tekst | Załóż konto |  |
| T0033 | tekst | Masz już konto? | Masz już konto? [Zaloguj się] |
| T0034 | tekst | Zaloguj się |  |

### `src/app/(auth)/rejestracja/sign-up-form.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0035 | napis | use client |  |
| T0036 | etykieta | Rodzic |  |
| T0037 | etykieta | Rezerwuję lekcje dla dziecka |  |
| T0038 | etykieta | Uczeń (18+) |  |
| T0039 | etykieta | Rezerwuję lekcje dla siebie |  |
| T0040 | etykieta | Korepetytor |  |
| T0041 | etykieta | Chcę uczyć i zarabiać na lekcjach |  |
| T0042 | tekst | Kim jesteś? |  |
| T0043 | tekst | Imię i nazwisko |  |
| T0044 | tekst | Na profilu pokażemy tylko imię i pierwszą literę nazwiska. |  |
| T0045 | tekst | Hasło |  |
| T0046 | tekst | Co najmniej 8 znaków. |  |
| T0047 | tekst | Mam ukończone 18 lat i akceptuję regulamin oraz politykę prywatności. | Mam ukończone 18 lat i akceptuję regulamin oraz politykę prywatności. {role === "parent" && " Konto dla dziecka} |
| T0048 | napis | Konto dla dziecka założysz później w panelu. |  |
| T0049 | tekst | Chcę dostawać e-maile o nowościach (opcjonalnie). |  |
| T0050 | napis | Zakładanie konta… |  |
| T0051 | napis | Załóż konto |  |

### `src/app/konto-zawieszone/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0423 | etykieta | Konto zawieszone |  |
| T0424 | tekst | Konto zawieszone |  |
| T0425 | tekst | Twoje konto jest tymczasowo zawieszone. Napisz do nas, a wyjaśnimy sprawę. |  |
| T0426 | tekst | Wyloguj |  |

### `src/app/konto/account-form.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0427 | napis | use client |  |
| T0428 | tekst | Imię i nazwisko |  |
| T0429 | tekst | Korepetytorzy widzą tylko imię i pierwszą literę nazwiska. |  |
| T0430 | tekst | Telefon (opcjonalnie) |  |
| T0431 | tekst | Miasto (opcjonalnie) |  |
| T0432 | tekst | Nie pokazujemy telefonu korepetytorom. Rozmawiacie przez czat w aplikacji. |  |
| T0433 | tekst | Chcę dostawać e-maile o nowościach i promocjach. Zgodę możesz wycofać w każdej chwili. |  |
| T0434 | napis | Zapisywanie… |  |
| T0435 | napis | Zapisz zmiany |  |

### `src/app/konto/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0436 | napis | use server |  |
| T0437 | komunikat błędu | Podaj imię i nazwisko. |  |
| T0438 | komunikat błędu | Numer telefonu wygląda na niepoprawny. |  |
| T0439 | komunikat błędu | Nie udało się zapisać zmian. |  |
| T0440 | komunikat | Zapisano. |  |

### `src/app/konto/haslo/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0441 | napis | use server |  |
| T0442 | komunikat błędu | Hasło musi mieć co najmniej 8 znaków. |  |
| T0443 | komunikat błędu | Hasła się różnią. |  |
| T0444 | komunikat błędu | To hasło jest za słabe. Wybierz dłuższe albo trudniejsze do odgadnięcia. |  |
| T0445 | komunikat błędu | Nowe hasło musi się różnić od obecnego. |  |
| T0446 | komunikat błędu | Nie udało się zmienić hasła. |  |
| T0447 | komunikat | Hasło zmienione. |  |

### `src/app/konto/haslo/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0448 | etykieta | Zmiana hasła |  |
| T0449 | tekst | Zmiana hasła |  |

### `src/app/konto/haslo/password-form.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0450 | napis | use client |  |
| T0451 | tekst | Nowe hasło |  |
| T0452 | tekst | Powtórz hasło |  |
| T0453 | napis | Zapisywanie… |  |
| T0454 | napis | Zapisz hasło |  |

### `src/app/konto/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0455 | etykieta | Moje konto |  |
| T0456 | etykieta | Dzieci |  |
| T0457 | etykieta | Profile uczniów: imię, poziom, cele |  |
| T0458 | etykieta | Płatności |  |
| T0459 | etykieta | Historia i potwierdzenia do pobrania |  |
| T0460 | etykieta | Płatności |  |
| T0461 | etykieta | Historia i potwierdzenia do pobrania |  |
| T0462 | etykieta | Profil korepetytora |  |
| T0463 | etykieta | Opis, przedmioty, ceny, zdjęcie |  |
| T0464 | etykieta | Finanse |  |
| T0465 | etykieta | Zarobki, wypłaty, CSV |  |
| T0466 | etykieta | Plan Free / Pro |  |
| T0467 | etykieta | Opłaty platformy i abonament |  |
| T0468 | tekst | Moje konto |  |
| T0469 | napis | · z nami od {formatDate(profile.created_at)} |  |
| T0470 | tekst | Dane |  |
| T0471 | tekst | Zmiana hasła |  |

## Rezerwacja i płatność

### `src/app/rezerwacja/[tutorSlug]/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0850 | napis | use server |  |
| T0851 | komunikat błędu | Wybierz przedmiot. |  |
| T0852 | komunikat błędu | Wybierz, dla kogo jest lekcja. |  |
| T0853 | komunikat błędu | Wybierz formę zajęć. |  |
| T0854 | komunikat błędu | Zaznacz zgodę na rozpoczęcie usługi przed upływem 14 dni. |  |
| T0855 | komunikat błędu | Podaj adres, pod który ma przyjechać korepetytor. |  |
| T0856 | komunikat błędu | Wybierz liczbę tygodni i sposób płatności. |  |
| T0857 | komunikat błędu | Wybierz pakiet. |  |

### `src/app/rezerwacja/[tutorSlug]/booking-form.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0858 | napis | use client |  |
| T0859 | etykieta | Z pakietu |  |
| T0860 | etykieta | zostało {pkg.left} z {pkg.total} |  |
| T0861 | etykieta | Jedna lekcja |  |
| T0862 | etykieta | Lekcja próbna |  |
| T0863 | etykieta | Co tydzień |  |
| T0864 | etykieta | o tej samej godzinie |  |
| T0865 | etykieta | Pakiet 4 lekcji |  |
| T0866 | etykieta | Pakiet 8 lekcji |  |
| T0867 | tekst | Przedmiot |  |
| T0868 | tekst | Dla kogo |  |
| T0869 | tekst | Rodzaj |  |
| T0870 | tekst | Pakiet ważny do | Pakiet ważny do {pkg.validUntil}. Ta lekcja jest już opłacona w pakiecie. |
| T0871 | tekst | Ten termin to 1. lekcja pakietu ( | Ten termin to 1. lekcja pakietu ({formatPLN(Math.floor(total / (effectiveK} za lekcję zamiast {formatPLN(offering.price)}). Kolejne rezerwujesz z profilu korepetytora bez płacenia. Pakiet jest ważny 60 dni, niewykorzystane lekcje zwracamy proporcjonalnie. |
| T0872 | tekst | za lekcję zamiast | Ten termin to 1. lekcja pakietu ({formatPLN(Math.floor(total / (effectiveK} za lekcję zamiast {formatPLN(offering.price)}). Kolejne rezerwujesz z profilu korepetytora bez płacenia. Pakiet jest ważny 60 dni, niewykorzystane lekcje zwracamy proporcjonalnie. |
| T0873 | tekst | ). Kolejne rezerwujesz z profilu korepetytora bez płacenia. Pakiet jest ważny 60 dni, niewykorzystane lekcje zwracamy proporcjonalnie. | Ten termin to 1. lekcja pakietu ({formatPLN(Math.floor(total / (effectiveK} za lekcję zamiast {formatPLN(offering.price)}). Kolejne rezerwujesz z profilu korepetytora bez płacenia. Pakiet jest ważny 60 dni, niewykorzystane lekcje zwracamy proporcjonalnie. |
| T0874 | tekst | Seria cotygodniowa |  |
| T0875 | tekst | termin zajęty, pominiemy go |  |
| T0876 | etykieta | Płacę z góry |  |
| T0877 | napis | {formatPLN(offering.price * seriesFree)} za {seriesFree} {plural(seriesFree, "lekcję", "lekcje", "lekcji")} |  |
| T0878 | etykieta | Co tydzień z karty |  |
| T0879 | napis | {formatPLN(offering.price)} 72 h przed każdą |  |
| T0880 | tekst | Teraz płacisz kartą za pierwszą lekcję i zapisujemy kartę. Za kolejne pobierzemy opłatę 72 h przed lekcją. Jeśli się nie uda, zapłacisz w panelu. Bez płatności na 24 h przed lekcją termin przepada. |  |
| T0881 | tekst | Forma zajęć |  |
| T0882 | tekst | (jedyna forma dla tego przedmiotu) |  |
| T0883 | tekst | Adres korepetytora zobaczysz po opłaceniu lekcji. |  |
| T0884 | tekst | Adres lekcji |  |
| T0885 | placeholder | ul. Przykładowa 1/2, Warszawa |  |
| T0886 | tekst | Korepetytor zobaczy go dopiero po opłaceniu. |  |
| T0887 | tekst | Z czym potrzebujesz pomocy? (opcjonalnie) |  |
| T0888 | placeholder | np. sprawdzian z funkcji w piątek |  |
| T0889 | napis | Z pakietu |  |
| T0890 | napis | Teraz (1. lekcja) |  |
| T0891 | napis | Do zapłaty |  |
| T0892 | tekst | Bezpłatne odwołanie do | Bezpłatne odwołanie do {props.cancellationWindowH} h przed lekcją {effectiveKind === "from_package" \|\| isPa}. Później lekcja przepada. Pieniądze trafiają do korepetytora dopiero po lekcji. |
| T0893 | tekst | h przed lekcją | Bezpłatne odwołanie do {props.cancellationWindowH} h przed lekcją {effectiveKind === "from_package" \|\| isPa}. Później lekcja przepada. Pieniądze trafiają do korepetytora dopiero po lekcji. |
| T0894 | napis | (lekcja wraca do pakietu) |  |
| T0895 | napis | (pełny zwrot) |  |
| T0896 | tekst | Żądam rozpoczęcia usługi przed upływem 14 dni na odstąpienie od umowy i przyjmuję do wiadomości, że po wykonaniu usługi tracę prawo odstąpienia. |  |
| T0897 | napis | W tym okresie są mniej niż 2 wolne terminy. |  |
| T0898 | komunikat | Płatności są chwilowo niedostępne. Spróbuj później. |  |
| T0899 | napis | Chwila… |  |
| T0900 | napis | Zarezerwuj z pakietu |  |
| T0901 | napis | Zarezerwuj lekcję próbną |  |
| T0902 | napis | Przejdź do płatności ({formatPLN(total)}) |  |
| T0903 | napis | Karta |  |
| T0904 | napis | BLIK, Przelewy24 lub karta |  |
| T0905 | tekst | · bezpieczna płatność Stripe | {weeklyCard ? "Karta" : "BLIK, Przelewy24} · bezpieczna płatność Stripe |

### `src/app/rezerwacja/[tutorSlug]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0906 | etykieta | Rezerwacja |  |
| T0907 | tekst | Wróć do profilu |  |
| T0908 | tekst | min · czas polski | {duration} min · czas polski |
| T0909 | tekst | Ten korepetytor nie prowadzi lekcji | Ten korepetytor nie prowadzi lekcji {duration}-minutowych. [Wybierz inny termin] . |
| T0910 | tekst | Wybierz inny termin |  |
| T0911 | tekst | Najpierw dodaj profil dziecka, dla którego rezerwujesz lekcję. | Najpierw dodaj profil dziecka, dla którego rezerwujesz lekcję. [Dodaj dziecko] . |
| T0912 | tekst | Dodaj dziecko |  |

### `src/app/rezerwacja/anulowano/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0913 | etykieta | Rezerwacja anulowana |  |
| T0914 | tekst | Rezerwacja anulowana |  |
| T0915 | tekst | Nie pobraliśmy żadnych pieniędzy, a termin jest znowu wolny. |  |
| T0916 | tekst | Wybierz termin ponownie |  |

### `src/app/rezerwacja/sukces/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0917 | etykieta | Rezerwacja |  |
| T0918 | tekst | Lekcja zarezerwowana |  |
| T0919 | napis | Zapłacono {formatPLN(booking.total_amount)}. |  |
| T0920 | tekst | Przed lekcją wyślemy Ci przypomnienie e-mailem. | {booking.total_amount > 0 ? `Zapłacono ${} Przed lekcją wyślemy Ci przypomnienie e-mailem. |
| T0921 | tekst | Pakiet aktywny |  |
| T0922 | tekst | Płatność przyszła po czasie, a pierwszy termin zajął już ktoś inny. Pakiet jest opłacony w całości. Ta lekcja wróciła do pakietu, więc wybierz dla niej inny termin. |  |
| T0923 | tekst | Ten termin zajął ktoś inny |  |
| T0924 | tekst | Płatność przyszła po czasie, a termin był już zajęty. Zwróciliśmy całą kwotę. Pieniądze wrócą na Twoje konto w ciągu kilku dni roboczych. |  |
| T0925 | tekst | Płatność nie doszła do skutku |  |
| T0926 | tekst | Termin jest znowu wolny. Możesz zarezerwować go jeszcze raz. |  |
| T0927 | tekst | Czekamy na potwierdzenie płatności |  |
| T0928 | tekst | Przy przelewie przez Przelewy24 bank potwierdza płatność z opóźnieniem. Do tego czasu trzymamy dla Ciebie termin. Odśwież stronę za chwilę. |  |
| T0929 | napis | Lekcja |  |
| T0930 | napis | · lekcja próbna |  |
| T0931 | tekst | Seria: | Seria: {lessonsCount(lessons.length)} co tydzień {booking.series_payment === "weekly" ? ` } |
| T0932 | tekst | co tydzień | Seria: {lessonsCount(lessons.length)} co tydzień {booking.series_payment === "weekly" ? ` } |
| T0933 | napis | · kolejne {lessons.length - paidLessons} obciążymy z zapisanej karty 72 h przed lekcją |  |
| T0934 | napis | · opłacona z góry |  |
| T0935 | tekst | Kolejne lekcje z pakietu zarezerwujesz na profilu korepetytora, już bez płacenia. |  |
| T0936 | tekst | Lekcja online. Link do lekcji pojawi się w panelu 10 minut przed startem. |  |
| T0937 | tekst | Adres: | Adres: {lesson.address} |
| T0938 | tekst | Dodaj do kalendarza | […] Dodaj do kalendarza |
| T0939 | tekst | Wybierz inny termin |  |
| T0940 | tekst | Moje lekcje |  |

## Panel rodzica / ucznia

### `src/app/panel/dzieci/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0692 | napis | use server |  |
| T0693 | komunikat błędu | Podaj imię. |  |
| T0694 | komunikat błędu | Wybierz poziom. |  |
| T0695 | komunikat błędu | Nie udało się dodać profilu. Spróbuj ponownie. |  |
| T0696 | komunikat | Dodano profil: {parsed.data.firstName}. |  |

### `src/app/panel/dzieci/add-child-form.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0697 | napis | use client |  |
| T0698 | tekst | Imię |  |
| T0699 | tekst | Poziom |  |
| T0700 | tekst | Wybierz… |  |
| T0701 | tekst | Cel (opcjonalnie) |  |
| T0702 | placeholder | np. poprawa oceny z matematyki |  |
| T0703 | tekst | Uwagi dla korepetytora (opcjonalnie) |  |
| T0704 | placeholder | np. dysleksja, lubi przykłady z życia |  |
| T0705 | napis | Zapisywanie… |  |
| T0706 | napis | Dodaj |  |

### `src/app/panel/dzieci/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0707 | etykieta | Dzieci |  |
| T0708 | tekst | Dzieci |  |
| T0709 | tekst | Zapisujemy tylko imię i poziom nauki. Nie prosimy o nazwisko, datę urodzenia ani zdjęcie. |  |
| T0710 | tekst | Usuń |  |
| T0711 | tekst | Dodaj dziecko |  |

### `src/app/panel/lekcje/[id]/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0712 | napis | use server |  |
| T0713 | komunikat błędu | Wybierz nowy termin. |  |
| T0714 | komunikat błędu | Wybierz powód. |  |
| T0715 | komunikat błędu | Opisz krótko, co się stało (min. 10 znaków). |  |
| T0716 | komunikat błędu | Wybierz ocenę. |  |
| T0717 | komunikat błędu | Usuń z opinii dane kontaktowe i linki. |  |
| T0718 | komunikat błędu | Ta lekcja ma już Twoją opinię. |  |
| T0719 | komunikat błędu | Tej lekcji nie można ocenić. |  |
| T0720 | komunikat | Dziękujemy za opinię! |  |

### `src/app/panel/lekcje/[id]/lesson-forms.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0721 | napis | use client |  |
| T0722 | napis | Otwieranie płatności… |  |
| T0723 | napis | Odwoływanie… |  |
| T0724 | napis | Tak, odwołaj lekcję |  |
| T0725 | tekst | Nie |  |
| T0726 | tekst | Odwołaj lekcję |  |
| T0727 | tekst | Zaproponuj inny termin |  |
| T0728 | tekst | Nowy termin |  |
| T0729 | napis | Ładowanie terminów… |  |
| T0730 | napis | Wybierz… |  |
| T0731 | napis | Brak wolnych terminów w najbliższych 2 tygodniach |  |
| T0732 | tekst | Wiadomość (opcjonalnie) |  |
| T0733 | tekst | Korepetytor musi zaakceptować zmianę. Do tego czasu obowiązuje obecny termin. |  |
| T0734 | tekst | Wyślij propozycję |  |
| T0735 | etykieta | Korepetytor nie przyszedł albo się nie połączył |  |
| T0736 | etykieta | Lekcja nie odbyła się tak, jak powinna |  |
| T0737 | etykieta | Problemy techniczne |  |
| T0738 | etykieta | Inny powód |  |
| T0739 | tekst | Zgłoś problem |  |
| T0740 | tekst | Co się stało? |  |
| T0741 | tekst | Wybierz… |  |
| T0742 | tekst | Opis |  |
| T0743 | tekst | Zgłoszenie możesz wysłać do | Zgłoszenie możesz wysłać do {deadline}. Wypłata dla korepetytora zostanie wstrzymana do decyzji zespołu. |
| T0744 | tekst | Wyślij zgłoszenie |  |
| T0745 | etykieta dla czytnika ekranu | Ocena |  |
| T0746 | napis | {r} z 5 |  |
| T0747 | placeholder | Co było dobre? Co można poprawić? (opcjonalnie) |  |
| T0748 | etykieta dla czytnika ekranu | Opinia |  |
| T0749 | tekst | Wyślij opinię |  |

### `src/app/panel/lekcje/[id]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0750 | etykieta | Lekcja |  |
| T0751 | tekst | Moje lekcje | […] Moje lekcje |
| T0752 | napis | {duration} min |  |
| T0753 | napis | · lekcja próbna |  |
| T0754 | napis | · seria cotygodniowa |  |
| T0755 | napis | · z pakietu |  |
| T0756 | tekst | Korepetytor: | Korepetytor: [{tutor.display_name}] |
| T0757 | tekst | Napisz do korepetytora | […] Napisz do korepetytora |
| T0758 | napis | Lekcja online (Jitsi) |  |
| T0759 | napis | Adres: {lesson.address ?? "brak"} |  |
| T0760 | tekst | Odwołana za późno, więc zgodnie z zasadami bez zwrotu. |  |
| T0761 | tekst | Dołącz do lekcji | […] Dołącz do lekcji |
| T0762 | tekst | Link do lekcji pojawi się 10 minut przed startem. |  |
| T0763 | tekst | Dodaj do kalendarza | […] Dodaj do kalendarza |
| T0764 | tekst | Lekcja z serii czeka na płatność |  |
| T0765 | napis | Pobierzemy opłatę z zapisanej karty 72 h przed lekcją. Możesz też zapłacić od razu. |  |
| T0766 | napis | Zapłać najpóźniej 24 h przed lekcją. Inaczej termin wróci do korepetytora. |  |
| T0767 | napis | Opłać teraz ({formatPLN(lesson.price)}) |  |
| T0768 | tekst | Twoja wiadomość do korepetytora |  |
| T0769 | tekst | Zmiana planów? |  |
| T0770 | tekst | Czekasz na odpowiedź korepetytora w sprawie terminu: | Czekasz na odpowiedź korepetytora w sprawie terminu: [{formatLessonTime(pendingRequest.new_star}]. |
| T0771 | tekst | Notatka z lekcji | Notatka z lekcji{note.progress ? ` · postęp ${note.progre} |
| T0772 | napis | · postęp {note.progress}/5 |  |
| T0773 | napis | Temat |  |
| T0774 | napis | Co poszło dobrze |  |
| T0775 | napis | Nad czym pracować |  |
| T0776 | napis | Zadanie domowe |  |
| T0777 | tekst | Jak oceniasz lekcję? |  |
| T0778 | tekst | Twoja opinia: | Twoja opinia: [{"★".repeat(review.rating)}] {review.text} |
| T0779 | tekst | Coś poszło nie tak? |  |
| T0780 | tekst | Zgłoszenie |  |
| T0781 | napis | Sprawdzamy zgłoszenie. |  |
| T0782 | napis | Rozpatrzone. Szczegóły wysłaliśmy e-mailem. |  |
| T0783 | tekst | Cena: | Cena: [{formatPLN(lesson.price)}] {refunded > 0 && <> · zwrócono: <span cla} |
| T0784 | tekst | · zwrócono: |  |

### `src/app/panel/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0785 | etykieta | Moje lekcje |  |
| T0786 | etykieta | Nadchodzące |  |
| T0787 | etykieta | Przeszłe |  |
| T0788 | etykieta | Odwołane |  |
| T0789 | napis | Cześć |  |
| T0790 | tekst | Cześć, | Cześć, {firstName}! |
| T0791 | tekst | Płatności i potwierdzenia |  |
| T0792 | etykieta dla czytnika ekranu | Rodzaj lekcji |  |
| T0793 | etykieta dla czytnika ekranu | Pakiety |  |
| T0794 | tekst | Pakiet: | Pakiet: {p.booking.offering?.subject?.name} · {tutorById.get(p.tutor_id)} {isParent && ` · ${studentName.get(p.stud} |
| T0795 | napis | Została |  |
| T0796 | napis | Zostały |  |
| T0797 | napis | Zostało |  |
| T0798 | tekst | lekcji · ważny do | {plural(p.lessons_total - p.lessons_used,} {p.lessons_total - p.lessons_used} z {p.lessons_total} lekcji · ważny do {formatLessonTime(p.valid_until)} |
| T0799 | tekst | Zarezerwuj z pakietu |  |
| T0800 | etykieta dla czytnika ekranu | Filtr dziecka |  |
| T0801 | etykieta | Wszystkie dzieci |  |
| T0802 | tekst | Dołącz do lekcji |  |
| T0803 | tekst | szczegóły |  |
| T0804 | napis | Brak zaplanowanych lekcji |  |
| T0805 | napis | Brak przeszłych lekcji |  |
| T0806 | napis | Brak odwołanych lekcji |  |
| T0807 | napis | Gdy rodzic zarezerwuje lekcję, zobaczysz ją tutaj. |  |
| T0808 | napis | Znajdź korepetytora, wybierz termin i zapłać BLIK-iem. |  |
| T0809 | tekst | Szukaj korepetytora |  |
| T0810 | tekst | Dzieci |  |
| T0811 | tekst | Zarządzaj |  |
| T0812 | tekst | Dodaj profil dziecka, żeby zarezerwować dla niego lekcję. |  |

### `src/app/panel/platnosci/[id]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0813 | etykieta | Potwierdzenie płatności |  |
| T0814 | etykieta | opłacona |  |
| T0815 | etykieta | zwrócona w całości |  |
| T0816 | etykieta | częściowo zwrócona |  |
| T0817 | etykieta | w toku |  |
| T0818 | tekst | Płatności | […] Płatności |
| T0819 | tekst | Potwierdzenie płatności |  |
| T0820 | tekst | Nr | Nr {p.id.slice(0, 8).toUpperCase()} […] {formatLessonTime(p.created_at)} |
| T0821 | tekst | Płacący |  |
| T0822 | tekst | Korepetytor |  |
| T0823 | tekst | Usługa |  |
| T0824 | tekst | Metoda |  |
| T0825 | tekst | Status |  |
| T0826 | tekst | Lekcja |  |
| T0827 | tekst | Uczeń |  |
| T0828 | tekst | Kwota |  |
| T0829 | napis | Pakiet lekcji (terminy rezerwujesz z puli) |  |
| T0830 | tekst | Zapłacono: | Zapłacono: [{formatPLN(p.amount)}] |
| T0831 | tekst | Zwrot | Zwrot {formatLessonTime(r.created_at)}: −{formatPLN(r.amount)} |
| T0832 | tekst | Płatność obsłużył Stripe (identyfikator | Płatność obsłużył Stripe (identyfikator {p.stripe_payment_intent_id ?? "brak"}). Dokument potwierdza zapłatę i nie jest fakturą VAT. |
| T0833 | tekst | ). Dokument potwierdza zapłatę i nie jest fakturą VAT. | Płatność obsłużył Stripe (identyfikator {p.stripe_payment_intent_id ?? "brak"}). Dokument potwierdza zapłatę i nie jest fakturą VAT. |

### `src/app/panel/platnosci/[id]/print-button.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0834 | napis | use client |  |
| T0835 | tekst | Drukuj / PDF | […] Drukuj / PDF |

### `src/app/panel/platnosci/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0836 | etykieta | Płatności |  |
| T0837 | etykieta | w toku |  |
| T0838 | etykieta | opłacona |  |
| T0839 | etykieta | zwrócona |  |
| T0840 | etykieta | częściowo zwrócona |  |
| T0841 | etykieta | Lekcja |  |
| T0842 | etykieta | Lekcja próbna |  |
| T0843 | etykieta | Seria |  |
| T0844 | etykieta | Pakiet |  |
| T0845 | tekst | Moje lekcje | […] Moje lekcje |
| T0846 | tekst | Płatności |  |
| T0847 | napis | Płatność |  |
| T0848 | tekst | Brak płatności. |  |
| T0849 | tekst | Kliknij płatność, żeby otworzyć potwierdzenie. Możesz je wydrukować albo zapisać jako PDF. |  |

## Panel korepetytora i kreator

### `src/app/onboarding/tutor/[krok]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0533 | etykieta | Kreator profilu |  |
| T0534 | etykieta dla czytnika ekranu | Kroki kreatora |  |
| T0535 | tekst | Krok | Krok {step} z {STEPS.length} |

### `src/app/onboarding/tutor/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0536 | napis | use server |  |
| T0537 | komunikat błędu | Podaj cenę w złotych, np. 80 albo 79,50. |  |
| T0538 | komunikat błędu | Cena musi być między 10 a 1000 zł. |  |
| T0539 | komunikat | {label}: {CONTACT_KIND_MESSAGE[kind]} |  |
| T0540 | komunikat | {label}: tekst zawiera bardzo długi ciąg znaków bez spacji. |  |
| T0541 | komunikat błędu | Popraw zaznaczone pola. |  |
| T0542 | komunikat błędu | Podaj imię i nazwisko. |  |
| T0543 | komunikat błędu | Numer telefonu wygląda na niepełny. |  |
| T0544 | komunikat błędu | Wybierz miasto z listy. |  |
| T0545 | komunikat błędu | Nie udało się zapisać. Spróbuj ponownie. |  |
| T0546 | komunikat błędu | Nieprawidłowy plik zdjęcia. |  |
| T0547 | komunikat błędu | Nie udało się zapisać zdjęcia. |  |
| T0548 | napis | Zdjęcie zapisane. |  |
| T0549 | napis | Zdjęcie usunięte. |  |
| T0550 | komunikat błędu | Wybierz przedmiot. |  |
| T0551 | komunikat błędu | Zaznacz co najmniej jeden poziom. |  |
| T0552 | komunikat błędu | Zaznacz co najmniej jedną formę zajęć. |  |
| T0553 | komunikat błędu | Podaj cenę dla co najmniej jednej długości lekcji. |  |
| T0554 | komunikat błędu | Ten przedmiot jest już na liście. Usuń go, żeby zmienić ceny. |  |
| T0555 | komunikat błędu | Nie udało się dodać przedmiotu. |  |
| T0556 | komunikat | Dodano przedmiot. |  |
| T0557 | komunikat błędu | Nie udało się zapisać. |  |
| T0558 | komunikat | Zapisano. |  |
| T0559 | napis | Bio |  |
| T0560 | komunikat błędu | Bio musi mieć co najmniej {BIO_MIN_LENGTH} znaków. |  |
| T0561 | napis | Wykształcenie |  |
| T0562 | napis | Doświadczenie |  |
| T0563 | komunikat błędu | Wklej link do filmu na YouTube (youtube.com/watch?v=… albo youtu.be/…). |  |
| T0564 | komunikat błędu | Usuń dane kontaktowe (telefon, e-mail, linki, komunikatory). |  |
| T0565 | komunikat błędu | Nie udało się zapisać. |  |
| T0566 | komunikat błędu | Podaj godzinę. |  |
| T0567 | komunikat błędu | Koniec musi być po początku. |  |
| T0568 | komunikat błędu | Ten przedział nachodzi na inny w tym samym dniu. |  |
| T0569 | komunikat błędu | Nie udało się dodać przedziału. |  |
| T0570 | komunikat | Dodano. |  |
| T0571 | komunikat błędu | Nieprawidłowe ustawienia. |  |
| T0572 | komunikat błędu | Nie udało się zapisać. |  |
| T0573 | komunikat | Zapisano ustawienia. |  |
| T0574 | komunikat błędu | Zaakceptuj regulamin, żeby opublikować profil. |  |
| T0575 | komunikat błędu | Nie udało się zapisać ustawień. |  |
| T0576 | komunikat błędu | Nie udało się opublikować profilu. |  |

### `src/app/onboarding/tutor/layout.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0577 | tekst | Zapisz i wróć później |  |

### `src/app/onboarding/tutor/steps/photo-upload.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0578 | napis | use client |  |
| T0579 | komunikat błędu | Wybierz zdjęcie JPG, PNG albo WebP. |  |
| T0580 | komunikat błędu | Zdjęcie może mieć najwyżej 2 MB. |  |
| T0581 | komunikat błędu | Nie udało się wgrać zdjęcia. |  |
| T0582 | tekst | Zdjęcie profilowe |  |
| T0583 | tekst | Wyraźna twarz, dobre światło. JPG/PNG/WebP do 2 MB. |  |
| T0584 | napis | Wgrywanie… |  |
| T0585 | napis | Zmień |  |
| T0586 | napis | Dodaj zdjęcie |  |
| T0587 | tekst | Usuń |  |

### `src/app/onboarding/tutor/steps/step-about.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0588 | napis | use client |  |
| T0589 | etykieta | Bio |  |
| T0590 | napis | {bio.trim().length} / min. {BIO_MIN_LENGTH} znaków. Napisz, jak prowadzisz lekcje, w czym pomagasz i jakie masz efekty. |  |
| T0591 | etykieta | Wykształcenie |  |
| T0592 | placeholder | np. Matematyka, Uniwersytet Warszawski |  |
| T0593 | etykieta | Doświadczenie |  |
| T0594 | placeholder | np. 5 lat, 40 maturzystów, średni wynik 82% |  |
| T0595 | etykieta | Wideo powitalne (opcjonalnie) |  |
| T0596 | komunikat | Link do YouTube. |  |
| T0597 | tekst | Nie podawaj telefonu, e-maila ani linków. Kontakt udostępniamy po pierwszej opłaconej lekcji. |  |
| T0598 | napis | Zapisywanie… |  |
| T0599 | napis | Zapisz i dalej |  |

### `src/app/onboarding/tutor/steps/step-availability.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0600 | napis | use client |  |
| T0601 | tekst | Podaj godziny, w których zwykle uczysz (czas polski). Uczniowie zobaczą w nich wolne terminy, bez już zajętych lekcji. Urlopy i pojedyncze zmiany dodasz później w kalendarzu. |  |
| T0602 | podpowiedź | Usuń przedział |  |
| T0603 | tekst | Dodaj przedział |  |
| T0604 | etykieta | Dzień |  |
| T0605 | etykieta | Od |  |
| T0606 | etykieta | Do |  |
| T0607 | tekst | Dodaj |  |
| T0608 | tekst | Dalej |  |
| T0609 | tekst | Ustawienia rezerwacji |  |
| T0610 | etykieta | Przerwa |  |
| T0611 | etykieta | Wyprzedzenie |  |
| T0612 | etykieta | Krok |  |
| T0613 | tekst | Przerwa między lekcjami, minimalny czas od rezerwacji do lekcji i co ile minut mogą zaczynać się lekcje. |  |
| T0614 | tekst | Zapisz ustawienia |  |

### `src/app/onboarding/tutor/steps/step-basics.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0615 | napis | use client |  |
| T0616 | etykieta | Imię i nazwisko |  |
| T0617 | komunikat | Na profilu pokażemy tylko imię i pierwszą literę nazwiska. |  |
| T0618 | etykieta | Miasto |  |
| T0619 | tekst | Wybierz… |  |
| T0620 | etykieta | Dzielnica |  |
| T0621 | komunikat | Dzięki temu łatwiej znajdą Cię uczniowie z okolicy. |  |
| T0622 | tekst | Nie podaję |  |
| T0623 | etykieta | Telefon (opcjonalnie) |  |
| T0624 | komunikat | Nie pokazujemy go publicznie. |  |
| T0625 | napis | Zapisywanie… |  |
| T0626 | napis | Zapisz i dalej |  |

### `src/app/onboarding/tutor/steps/step-offerings.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0627 | napis | use client |  |
| T0628 | napis | 45 min: {formatPLN(o.price_45)} |  |
| T0629 | napis | 60 min: {formatPLN(o.price_60)} |  |
| T0630 | napis | 90 min: {formatPLN(o.price_90)} |  |
| T0631 | tekst | Usuń |  |
| T0632 | tekst | Dalej |  |
| T0633 | tekst | Dodaj przedmiot |  |
| T0634 | etykieta | Przedmiot |  |
| T0635 | tekst | Wybierz… |  |
| T0636 | tekst | Poziomy |  |
| T0637 | tekst | Forma zajęć |  |
| T0638 | tekst | Cena w zł (wpisz tylko długości lekcji, które prowadzisz) |  |
| T0639 | placeholder | np. 80 |  |
| T0640 | tekst | Rabat na pakiety (%) |  |
| T0641 | tekst | 4 lekcje |  |
| T0642 | tekst | 8 lekcji |  |
| T0643 | napis | Dodawanie… |  |
| T0644 | napis | Dodaj przedmiot |  |
| T0645 | tekst | Lekcje stacjonarne |  |
| T0646 | etykieta | Adres lekcji u Ciebie |  |
| T0647 | komunikat | Uczeń zobaczy go dopiero po opłaceniu lekcji. |  |
| T0648 | placeholder | ul. Puławska 1/2 |  |
| T0649 | etykieta | Dojeżdżam do ucznia do (km) |  |
| T0650 | tekst | Zapisz |  |

### `src/app/onboarding/tutor/steps/step-publish.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0651 | napis | use client |  |
| T0652 | etykieta | Bez lekcji próbnej |  |
| T0653 | etykieta | Darmowa (1 na ucznia) |  |
| T0654 | etykieta | Za pół ceny |  |
| T0655 | etykieta | W normalnej cenie |  |
| T0656 | tekst | Bezpłatne odwołanie przez ucznia |  |
| T0657 | tekst | h przed | {h} h przed |
| T0658 | tekst | Jeśli uczeń odwoła lekcję później, lekcja jest płatna. Najczęściej wybierane: 24 h. |  |
| T0659 | tekst | Lekcja próbna |  |
| T0660 | tekst | Konto do wypłat (Stripe): | Konto do wypłat (Stripe): {tutor.payouts_enabled ? "podłączone ✓" :} |
| T0661 | napis | podłączone ✓ |  |
| T0662 | napis | niepodłączone |  |
| T0663 | napis | Wypłaty trafią na Twoje konto 48 h po każdej lekcji. |  |
| T0664 | napis | Bez tego profil nie pojawi się w wyszukiwarce. Możesz opublikować profil teraz, a konto podłączyć zaraz potem. |  |
| T0665 | tekst | Podłącz konto do wypłat |  |
| T0666 | tekst | Zanim opublikujesz: |  |
| T0667 | tekst | Akceptuję regulamin dla korepetytorów i zasady płatności w aplikacji. |  |
| T0668 | napis | Zapisywanie… |  |
| T0669 | napis | Zapisz zmiany |  |
| T0670 | napis | Opublikuj profil |  |

### `src/app/tutor/finanse/csv/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0968 | napis | Forbidden |  |
| T0969 | napis | Bad request |  |

### `src/app/tutor/finanse/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0970 | etykieta | Finanse |  |
| T0971 | etykieta | czeka na lekcję |  |
| T0972 | etykieta | wypłata po 48 h |  |
| T0973 | etykieta | wypłacone |  |
| T0974 | etykieta | wstrzymane (zgłoszenie) |  |
| T0975 | etykieta | odwołana |  |
| T0976 | etykieta | zwrócona |  |
| T0977 | tekst | Finanse |  |
| T0978 | tekst | Konto Stripe | […] Konto Stripe |
| T0979 | etykieta | Czeka na lekcję |  |
| T0980 | etykieta | Do wypłaty (po 48 h) |  |
| T0981 | etykieta | Wypłacone |  |
| T0982 | etykieta | Wstrzymane |  |
| T0983 | tekst | Limit działalności nierejestrowanej w tym kwartale |  |
| T0984 | napis | Limit przekroczony. Masz 7 dni na rejestrację firmy w CEIDG. Skonsultuj się z księgowym. |  |
| T0985 | napis | Zbliżasz się do limitu ({warnPct}%+). Rozważ rejestrację działalności. |  |
| T0986 | napis | Liczymy tylko lekcje opłacone w aplikacji. To podpowiedź, a nie porada podatkowa. |  |
| T0987 | tekst | Historia |  |
| T0988 | tekst | Nie masz jeszcze lekcji. |  |
| T0989 | tekst | Koszty płatności w Stripe pokrywamy my. Opłata platformy to wszystko, co potrącamy z lekcji. |  |

### `src/app/tutor/kalendarz/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0990 | napis | use server |  |
| T0991 | komunikat błędu | Podaj godzinę. |  |
| T0992 | komunikat błędu | Podaj datę. |  |
| T0993 | komunikat błędu | Koniec urlopu musi być po początku. |  |
| T0994 | komunikat błędu | Urlop nie może zaczynać się w przeszłości. |  |
| T0995 | komunikat błędu | Urlop może trwać najwyżej {MAX_VACATION_DAYS} dni naraz. |  |
| T0996 | komunikat błędu | Koniec musi być po początku. |  |
| T0997 | komunikat błędu | Data nie może być w przeszłości. |  |
| T0998 | komunikat | Te dni są już oznaczone jako urlop. |  |
| T0999 | komunikat błędu | Nie udało się zapisać. Spróbuj ponownie. |  |
| T1000 | napis | Dodano urlop ({rows.length} dni). |  |
| T1001 | napis | Zapisano. |  |

### `src/app/tutor/kalendarz/exception-form.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1002 | napis | use client |  |
| T1003 | etykieta | Urlop |  |
| T1004 | etykieta | Całe dni bez lekcji. |  |
| T1005 | etykieta | Blokada |  |
| T1006 | etykieta | Zablokuj kilka godzin jednego dnia. |  |
| T1007 | etykieta | Dodatkowe godziny |  |
| T1008 | etykieta | Jednorazowo, poza stałym grafikiem. |  |
| T1009 | tekst | Dodaj zmianę w grafiku |  |
| T1010 | etykieta dla czytnika ekranu | Rodzaj zmiany |  |
| T1011 | tekst | Od |  |
| T1012 | tekst | Do (włącznie) |  |
| T1013 | tekst | Dzień |  |
| T1014 | tekst | Od |  |
| T1015 | tekst | Do |  |
| T1016 | tekst | Zmiana nie odwołuje zarezerwowanych lekcji. Jeśli nie możesz ich poprowadzić, odwołaj je na stronie lekcji, a uczeń dostanie pełny zwrot. |  |
| T1017 | napis | Zapisywanie… |  |
| T1018 | napis | Zapisz |  |

### `src/app/tutor/kalendarz/ical-card.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1019 | napis | use client |  |
| T1020 | tekst | Twoje lekcje w Google Calendar |  |
| T1021 | tekst | W Google Calendar wybierz | W Google Calendar wybierz [Inne kalendarze → Z adresu URL] i wklej ten adres. Lekcje pojawią się automatycznie (odświeżanie co kilka godzin, zależnie od Google). |
| T1022 | tekst | Inne kalendarze → Z adresu URL |  |
| T1023 | tekst | i wklej ten adres. Lekcje pojawią się automatycznie (odświeżanie co kilka godzin, zależnie od Google). | W Google Calendar wybierz [Inne kalendarze → Z adresu URL] i wklej ten adres. Lekcje pojawią się automatycznie (odświeżanie co kilka godzin, zależnie od Google). |
| T1024 | etykieta dla czytnika ekranu | Adres kalendarza iCal |  |
| T1025 | napis | Skopiowano |  |
| T1026 | napis | Kopiuj |  |
| T1027 | tekst | Ten adres działa jak hasło. Nie udostępniaj go nikomu. |  |
| T1028 | tekst | Wygeneruj nowy |  |

### `src/app/tutor/kalendarz/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1029 | etykieta | Kalendarz |  |
| T1030 | etykieta | czeka na płatność |  |
| T1031 | etykieta | do opłacenia |  |
| T1032 | etykieta | odwołana |  |
| T1033 | tekst | Kalendarz |  |
| T1034 | tekst | Edytuj grafik tygodniowy |  |
| T1035 | etykieta dla czytnika ekranu | Poprzedni tydzień |  |
| T1036 | tekst | wróć do bieżącego tygodnia |  |
| T1037 | etykieta dla czytnika ekranu | Następny tydzień |  |
| T1038 | tekst | W tym tygodniu nie masz lekcji. Najbliższa: | W tym tygodniu nie masz lekcji. Najbliższa: {fmt(nextLessonDate)}. [Pokaż ten tydzień] |
| T1039 | tekst | Pokaż ten tydzień |  |
| T1040 | tekst | brak dostępności |  |
| T1041 | napis | uczeń |  |
| T1042 | etykieta | {e.date}\|{e.date} |  |
| T1043 | etykieta | {fmt(e.date, shortFormat)}, {e.start_time?.slice(0, 5)}–{e.end_time?.slice(0, 5)} |  |
| T1044 | napis | dodatkowe godziny |  |
| T1045 | tekst | Nadchodzące zmiany |  |
| T1046 | tekst | Brak urlopów i zmian w grafiku. |  |
| T1047 | tekst | usuń |  |

### `src/app/tutor/lekcje/[id]/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1048 | napis | use server |  |
| T1049 | komunikat błędu | Sprawdź pola notatki. |  |
| T1050 | komunikat błędu | Nie udało się zapisać notatki. |  |
| T1051 | komunikat | Notatka zapisana. Rodzic dostanie powiadomienie. |  |

### `src/app/tutor/lekcje/[id]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1052 | etykieta | Lekcja |  |
| T1053 | etykieta | oznaczona jako odbyta |  |
| T1054 | etykieta | uznana za odbytą automatycznie |  |
| T1055 | etykieta | uczeń odwołał za późno, więc lekcja jest płatna |  |
| T1056 | etykieta | uczeń nie przyszedł, więc lekcja jest płatna |  |
| T1057 | tekst | Pulpit | […] Pulpit |
| T1058 | napis | {Math.round((ends - starts) / 60_000)} min |  |
| T1059 | napis | lekcja próbna |  |
| T1060 | tekst | Uczeń: | Uczeń: [{lesson.student?.first_name}] {lesson.student?.level && <span className} |
| T1061 | tekst | Napisz do rodzica | […] Napisz do rodzica |
| T1062 | napis | Online (Jitsi) |  |
| T1063 | napis | U Ciebie |  |
| T1064 | napis | U ucznia: {lesson.address ?? "brak adresu"} |  |
| T1065 | tekst | Lekcja | Lekcja {COMPLETION[lesson.completion_reason]}. |
| T1066 | tekst | Dołącz do lekcji | […] Dołącz do lekcji |
| T1067 | tekst | Wiadomość przy rezerwacji: |  |
| T1068 | tekst | Cel: |  |
| T1069 | tekst | Uwagi: |  |
| T1070 | tekst | Prośba o przeniesienie |  |
| T1071 | tekst | Nowy termin: | Nowy termin: [{formatLessonTime(request.new_starts_at)}] |
| T1072 | tekst | Jak poszła lekcja? |  |
| T1073 | tekst | Notatka z lekcji |  |
| T1074 | napis | Lekcja się nie odbyła? |  |
| T1075 | napis | Nie możesz poprowadzić lekcji? |  |
| T1076 | tekst | Cena: | Cena: {formatPLN(lesson.price)} · prowizja: {formatPLN(lesson.platform_fee ?? 0)} · dla Ciebie: [{formatPLN(lesson.tutor_net ?? 0)}] |
| T1077 | tekst | · prowizja: | Cena: {formatPLN(lesson.price)} · prowizja: {formatPLN(lesson.platform_fee ?? 0)} · dla Ciebie: [{formatPLN(lesson.tutor_net ?? 0)}] |
| T1078 | tekst | · dla Ciebie: | Cena: {formatPLN(lesson.price)} · prowizja: {formatPLN(lesson.platform_fee ?? 0)} · dla Ciebie: [{formatPLN(lesson.tutor_net ?? 0)}] |
| T1079 | napis | Wypłacone {formatLessonTime(transfer.created_at)}. |  |
| T1080 | napis | Rozliczone. |  |
| T1081 | napis | Wypłata 48 h po lekcji. Tyle czasu uczeń ma na zgłoszenie problemu. |  |
| T1082 | napis | Wypłata wstrzymana. Uczeń zgłosił problem i czekamy na decyzję zespołu. |  |

### `src/app/tutor/lekcje/[id]/tutor-lesson-forms.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1083 | napis | use client |  |
| T1084 | tekst | Odbyła się |  |
| T1085 | tekst | Uczeń nie przyszedł |  |
| T1086 | tekst | Jeśli uczeń nie przyjdzie, lekcja jest płatna. Jeśli nic nie zaznaczysz, 24 h po końcu uznamy lekcję za odbytą. |  |
| T1087 | napis | Odwoływanie… |  |
| T1088 | napis | Tak, lekcja się nie odbyła |  |
| T1089 | napis | Tak, odwołaj |  |
| T1090 | tekst | Nie |  |
| T1091 | napis | Lekcja nie odbyła się z mojej winy |  |
| T1092 | napis | Odwołaj lekcję |  |
| T1093 | tekst | Akceptuję |  |
| T1094 | tekst | Odrzuć |  |
| T1095 | tekst | Temat |  |
| T1096 | placeholder | np. funkcja kwadratowa |  |
| T1097 | napis | Co poszło dobrze |  |
| T1098 | napis | Nad czym pracować |  |
| T1099 | napis | Zadanie domowe |  |
| T1100 | tekst | Postęp (1–5) |  |
| T1101 | tekst | bez oceny |  |
| T1102 | tekst | Notatka prywatna (widzisz tylko Ty) |  |
| T1103 | napis | Zapisywanie… |  |
| T1104 | napis | Zapisz zmiany |  |
| T1105 | napis | Zapisz notatkę |  |

### `src/app/tutor/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1106 | etykieta | Pulpit |  |
| T1107 | etykieta | u Ciebie |  |
| T1108 | etykieta | u ucznia |  |
| T1109 | etykieta | Szkic |  |
| T1110 | etykieta | Dokończ profil, żeby pojawić się w wyszukiwarce. |  |
| T1111 | etykieta | W weryfikacji |  |
| T1112 | etykieta | Sprawdzamy Twój profil. |  |
| T1113 | etykieta | Aktywny |  |
| T1114 | etykieta | Twój profil jest widoczny dla uczniów. |  |
| T1115 | etykieta | Zawieszony |  |
| T1116 | etykieta | Skontaktuj się z nami, żeby wyjaśnić sprawę. |  |
| T1117 | tekst | Pulpit |  |
| T1118 | tekst | Pro |  |
| T1119 | komunikat | Profil opublikowany. Uczniowie mogą Cię już znaleźć w wyszukiwarce. |  |
| T1120 | tekst | Dokończ profil |  |
| T1121 | tekst | To zajmie około 10 minut. | {status.hint} To zajmie około 10 minut. |
| T1122 | tekst | Przejdź do kreatora |  |
| T1123 | tekst | Zobacz swój profil publiczny |  |
| T1124 | etykieta | Zarobki w tym miesiącu |  |
| T1125 | etykieta | Do wypłaty |  |
| T1126 | etykieta | Nadchodzące lekcje |  |
| T1127 | etykieta | Średnia ocena |  |
| T1128 | tekst | Finanse i eksport CSV → |  |
| T1129 | tekst | Do zrobienia |  |
| T1130 | tekst | Prośba o przeniesienie lekcji z | Prośba o przeniesienie lekcji z [{formatLessonTime(r.lesson.starts_at)}] |
| T1131 | tekst | odpowiedz → |  |
| T1132 | tekst | Oznacz lekcję: | Oznacz lekcję: {formatLessonTime(l.starts_at)} · {l.student?.first_name} |
| T1133 | tekst | oznacz → |  |
| T1134 | tekst | Najbliższe lekcje |  |
| T1135 | tekst | Kalendarz |  |
| T1136 | napis | lekcja próbna |  |
| T1137 | tekst | do opłacenia |  |
| T1138 | tekst | Brak zaplanowanych lekcji. |  |
| T1139 | tekst | Podłącz konto do wypłat |  |
| T1140 | tekst | Bez tego uczniowie nie znajdą Cię w wyszukiwarce. Zajmie to ok. 5–10 minut. |  |
| T1141 | tekst | Podłącz wypłaty |  |

### `src/app/tutor/plan/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1142 | napis | use server |  |

### `src/app/tutor/plan/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1143 | etykieta | Plan |  |
| T1144 | etykieta | Abonament |  |
| T1145 | etykieta | 0 zł |  |
| T1146 | etykieta | {formatPLN(proPrice)} / mies. |  |
| T1147 | etykieta | Opłata od lekcji {formatPLN(EXAMPLE_PRICE)}, uczeń z wyszukiwarki |  |
| T1148 | etykieta | Opłata od lekcji {formatPLN(EXAMPLE_PRICE)}, Twój własny uczeń |  |
| T1149 | etykieta | Wyróżnienie w wynikach wyszukiwania |  |
| T1150 | tekst | Plan |  |
| T1151 | napis | Pro |  |
| T1152 | napis | Free |  |
| T1153 | komunikat | Masz plan Pro. Niższe opłaty obowiązują dla lekcji opłaconych od teraz. |  |
| T1154 | komunikat | Płatności są chwilowo niedostępne. |  |
| T1155 | tekst | Free |  |
| T1156 | tekst | Pro |  |
| T1157 | tekst | Przy lekcjach po | Przy lekcjach po {formatPLN(EXAMPLE_PRICE)} Pro opłaca się od ok. [{breakEven} lekcji miesięcznie] z uczniami z wyszukiwarki. |
| T1158 | tekst | Pro opłaca się od ok. | Przy lekcjach po {formatPLN(EXAMPLE_PRICE)} Pro opłaca się od ok. [{breakEven} lekcji miesięcznie] z uczniami z wyszukiwarki. |
| T1159 | tekst | lekcji miesięcznie | {breakEven} lekcji miesięcznie |
| T1160 | tekst | z uczniami z wyszukiwarki. | Przy lekcjach po {formatPLN(EXAMPLE_PRICE)} Pro opłaca się od ok. [{breakEven} lekcji miesięcznie] z uczniami z wyszukiwarki. |
| T1161 | napis | Abonament Pro aktywny |  |
| T1162 | napis | Przejdź na Pro |  |
| T1163 | napis | Następne odnowienie: {formatLessonTime(tutor.plan_renews_at)}. Anulowanie działa od końca opłaconego okresu. |  |
| T1164 | napis | Anulowanie działa od końca opłaconego okresu. |  |
| T1165 | napis | Płacisz kartą co miesiąc przez Stripe. Możesz zrezygnować w każdej chwili, a Pro zostaje do końca opłaconego okresu. |  |
| T1166 | napis | niższa opłata od każdej lekcji |  |
| T1167 | napis | wyróżnienie w wynikach wyszukiwania |  |
| T1168 | napis | faktury za abonament w panelu Stripe |  |
| T1169 | napis | Zarządzaj abonamentem |  |
| T1170 | napis | Przejdź na Pro ({formatPLN(proPrice)} / mies.) |  |

### `src/app/tutor/profil/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1171 | etykieta | Mój profil |  |
| T1172 | tekst | Mój profil |  |
| T1173 | tekst | Zobacz publiczny profil | […] Zobacz publiczny profil |
| T1174 | etykieta | Finanse |  |
| T1175 | etykieta | Zarobki, wypłaty, eksport CSV, limit działalności |  |
| T1176 | etykieta | Wypłaty |  |
| T1177 | etykieta | Konto Stripe do przelewów za lekcje |  |
| T1178 | etykieta | Plan Free / Pro |  |
| T1179 | etykieta | Opłaty platformy i abonament |  |
| T1180 | etykieta | Znaczek „Zweryfikowany” |  |
| T1181 | etykieta | Dokument tożsamości i zaświadczenie z rejestru |  |
| T1182 | tekst | Tryb wakacyjny |  |
| T1183 | napis | Twój profil jest ukryty w wyszukiwarce, ale nadal działa pod swoim adresem. |  |
| T1184 | napis | Ukryj profil w wyszukiwarce, gdy nie przyjmujesz nowych uczniów. |  |
| T1185 | napis | Wracam, pokaż profil |  |
| T1186 | napis | Włącz tryb wakacyjny |  |

### `src/app/tutor/uczniowie/[id]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1187 | etykieta | Karta ucznia |  |
| T1188 | tekst | Uczniowie | […] Uczniowie |
| T1189 | napis | własny uczeń |  |
| T1190 | napis | z wyszukiwarki |  |
| T1191 | tekst | · uczy się z Tobą od | {levelLabel(student.level)} · uczy się z Tobą od {formatDate(pair.created_at)} |
| T1192 | tekst | Cel: | Cel: {student.goals} |
| T1193 | tekst | Uwagi rodzica: | Uwagi rodzica: {student.notes} |
| T1194 | tekst | Lekcje ( | Lekcje ({lessons?.length ?? 0}) |
| T1195 | tekst | Temat: | Temat: {note.topic} {note.homework && ` · zadanie: ${note.hom} {note.progress && ` · postęp ${note.progr} |
| T1196 | napis | · zadanie: {note.homework} |  |
| T1197 | napis | · postęp {note.progress}/5 |  |
| T1198 | tekst | Prywatnie: | Prywatnie: {priv.body} |
| T1199 | tekst | Nie ma jeszcze lekcji. |  |

### `src/app/tutor/uczniowie/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1200 | napis | use server |  |
| T1201 | komunikat błędu | Nie udało się utworzyć zaproszenia. |  |
| T1202 | komunikat | Zaproszenie gotowe. Skopiuj link albo pokaż kod QR. |  |

### `src/app/tutor/uczniowie/invite-card.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1203 | napis | use client |  |
| T1204 | etykieta dla czytnika ekranu | Kopiuj link |  |
| T1205 | napis | Ukryj QR |  |

### `src/app/tutor/uczniowie/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1206 | etykieta | Uczniowie |  |
| T1207 | tekst | Uczniowie |  |
| T1208 | tekst | Zaproś własnego ucznia |  |
| T1209 | tekst | Uczeń, który przyjdzie z Twojego zaproszenia, płaci niższą opłatę platformy | Uczeń, który przyjdzie z Twojego zaproszenia, płaci niższą opłatę platformy {ownFee ? `: ${ownFee.rate_bps / 100}% + } zamiast zwykłej prowizji. Każdy link działa dla jednego ucznia. Uczniowie, którzy znaleźli Cię w wyszukiwarce, zostają przy zwykłej prowizji. |
| T1210 | napis | : {ownFee.rate_bps / 100}% + {(ownFee.fixed_grosze / 100).toFixed(2).replace(".", ",")} zł |  |
| T1211 | tekst | zamiast zwykłej prowizji. Każdy link działa dla jednego ucznia. Uczniowie, którzy znaleźli Cię w wyszukiwarce, zostają przy zwykłej prowizji. | Uczeń, który przyjdzie z Twojego zaproszenia, płaci niższą opłatę platformy {ownFee ? `: ${ownFee.rate_bps / 100}% + } zamiast zwykłej prowizji. Każdy link działa dla jednego ucznia. Uczniowie, którzy znaleźli Cię w wyszukiwarce, zostają przy zwykłej prowizji. |
| T1212 | placeholder | Dla kogo? Na przykład Ola, 2 LO (opcjonalnie) |  |
| T1213 | etykieta dla czytnika ekranu | Opis zaproszenia |  |
| T1214 | tekst | Utwórz link |  |
| T1215 | napis | Zaproszenie |  |
| T1216 | tekst | Usuń |  |
| T1217 | tekst | Twoi uczniowie ( | Twoi uczniowie ({pairs?.length ?? 0}) |
| T1218 | tekst | Zobaczysz ich tu po pierwszej rezerwacji albo po przyjęciu zaproszenia. |  |
| T1219 | tekst | następna | następna {formatDate(s.next)} |
| T1220 | napis | własny |  |
| T1221 | napis | z wyszukiwarki |  |

### `src/app/tutor/weryfikacja/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1222 | napis | use server |  |
| T1223 | komunikat błędu | Nieprawidłowy plik. |  |
| T1224 | komunikat błędu | Nie udało się wysłać dokumentu. |  |
| T1225 | komunikat | Dokument wysłany. Zwykle sprawdzamy go w 1–2 dni robocze. |  |

### `src/app/tutor/weryfikacja/document-upload.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1226 | napis | use client |  |
| T1227 | komunikat błędu | Wybierz plik PDF, JPG albo PNG. |  |
| T1228 | komunikat błędu | Plik może mieć najwyżej 10 MB. |  |
| T1229 | komunikat błędu | Nie udało się wgrać pliku. |  |
| T1230 | napis | Wysyłanie… |  |

### `src/app/tutor/weryfikacja/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1231 | etykieta | Weryfikacja |  |
| T1232 | tekst | Mój profil | […] Mój profil |
| T1233 | tekst | Znaczek „Zweryfikowany” |  |
| T1234 | tekst | Twój profil jest zweryfikowany | […] Twój profil jest zweryfikowany{v?.reviewed_at && ` (od ${formatDate(v.r}. |
| T1235 | napis | (od {formatDate(v.reviewed_at)}) |  |
| T1236 | tekst | Dokument wysłany | Dokument wysłany {v?.submitted_at && formatDate(v.submitte}. Zwykle sprawdzamy go w 1–2 dni robocze. |
| T1237 | napis | Prosimy o poprawkę |  |
| T1238 | napis | Weryfikacja odrzucona |  |
| T1239 | tekst | Rodzice częściej wybierają zweryfikowanych korepetytorów. Znaczek widać w wynikach wyszukiwania i na profilu. |  |
| T1240 | tekst | Wgraj jeden plik (PDF, JPG lub PNG, do 10 MB) z: |  |
| T1241 | tekst | dokumentem tożsamości (możesz zasłonić numer i zdjęcie, zostaw imię i nazwisko), |  |
| T1242 | tekst | zaświadczeniem o niekaralności albo informacją z Rejestru Sprawców Przestępstw na Tle Seksualnym. |  |
| T1243 | tekst | Plik widzi tylko nasz zespół, a każde otwarcie zapisujemy. |  |
| T1244 | napis | Wgraj dokument |  |
| T1245 | napis | Wgraj poprawiony dokument |  |

### `src/app/tutor/wyplaty/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1246 | napis | use server |  |

### `src/app/tutor/wyplaty/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1247 | etykieta | Wypłaty |  |
| T1248 | tekst | Wypłaty |  |
| T1249 | komunikat | Konto podłączone. Wypłaty są aktywne. |  |
| T1250 | komunikat | Link do formularza wygasł. Kliknij przycisk jeszcze raz. |  |
| T1251 | komunikat | Wypłaty są chwilowo niedostępne. Spróbuj później. |  |
| T1252 | napis | Wypłaty aktywne |  |
| T1253 | napis | Dokończ podłączanie konta |  |
| T1254 | napis | Podłącz konto do wypłat |  |
| T1255 | napis | Pieniądze za lekcję wysyłamy 48 h po lekcji. Tyle czasu uczeń ma na zgłoszenie problemu. |  |
| T1256 | napis | Stripe potrzebuje jeszcze kilku informacji. Bez tego profil nie jest widoczny w wyszukiwarce. |  |
| T1257 | napis | Dane, dowód i numer konta podajesz w bezpiecznym formularzu Stripe (ok. 5–10 minut). Bez tego profil nie jest widoczny w wyszukiwarce. |  |
| T1258 | tekst | Otwórz panel wypłat Stripe |  |
| T1259 | napis | Kontynuuj w Stripe |  |
| T1260 | napis | Podłącz konto do wypłat |  |
| T1261 | tekst | Stripe to licencjonowana instytucja płatnicza. Sprawdza tożsamość, bo wymagają tego przepisy, i przelewa pieniądze. My nie przechowujemy numeru Twojego konta ani dokumentów. |  |

## Wiadomości

### `src/app/wiadomosci/[id]/chat-thread.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1262 | napis | use client |  |
| T1263 | tekst | Napisz pierwszą wiadomość. |  |
| T1264 | tekst | zgłoś | […] zgłoś |
| T1265 | placeholder | Napisz wiadomość… |  |
| T1266 | etykieta dla czytnika ekranu | Treść wiadomości |  |
| T1267 | etykieta dla czytnika ekranu | Wyślij |  |

### `src/app/wiadomosci/[id]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1268 | etykieta | Rozmowa |  |
| T1269 | napis | Rodzic |  |
| T1270 | napis | Korepetytor |  |
| T1271 | tekst | Wiadomości | […] Wiadomości |
| T1272 | tekst | Zarezerwuj lekcję |  |
| T1273 | tekst | Do pierwszej opłaconej lekcji ukrywamy numery telefonów, e-maile i linki. Gdy płacisz w aplikacji, oddajemy pieniądze, jeśli korepetytor odwoła lekcję, i pomagamy, gdy coś pójdzie nie tak. | […] Do pierwszej opłaconej lekcji ukrywamy numery telefonów, e-maile i linki. Gdy płacisz w aplikacji, oddajemy pieniądze, jeśli korepetytor odwoła lekcję, i pomagamy, gdy coś pójdzie nie tak. |

### `src/app/wiadomosci/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1274 | napis | use server |  |
| T1275 | napis | Ukryliśmy dane kontaktowe. Pokażemy je po pierwszej opłaconej lekcji. |  |
| T1276 | komunikat | Dziękujemy. Sprawdzimy tę wiadomość. |  |

### `src/app/wiadomosci/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1277 | etykieta | Wiadomości |  |
| T1278 | tekst | Wiadomości |  |
| T1279 | komunikat | Nie udało się rozpocząć rozmowy z tym korepetytorem. |  |
| T1280 | napis | Nie masz jeszcze wiadomości od uczniów. |  |
| T1281 | napis | Wejdź na profil korepetytora i kliknij „Napisz wiadomość”. |  |
| T1282 | napis | Rodzic |  |
| T1283 | napis | Korepetytor |  |
| T1284 | napis | Brak wiadomości |  |

## Panel admina

### `src/app/admin/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0052 | napis | use server |  |
| T0053 | napis | Wypłacono: {r.paid}, czeka na konto Stripe korepetytora: {r.waiting}{r.failed ? `, błędy: ${r.failed}` : ""}. |  |
| T0054 | napis | Obciążenia serii: {series.charged} udanych, {series.failed} nieudanych. |  |
| T0055 | napis | Wygasłe pakiety: {packages.expired} (zwrócono {(packages.refunded / 100).toFixed(2)} zł). |  |
| T0056 | napis | E-maile: {mail.sent} wysłanych{mail.failed ? `, ${mail.failed} błędów` : ""}{process.env.RESEND_API_KEY ? "" : " (tylko log, brak RESEND_API_KEY)"}. |  |

### `src/app/admin/admin-ui.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0057 | napis | use client |  |
| T0058 | etykieta | Przegląd |  |
| T0059 | etykieta | Użytkownicy |  |
| T0060 | etykieta | Weryfikacja |  |
| T0061 | etykieta | Lekcje |  |
| T0062 | etykieta | Spory |  |
| T0063 | etykieta | Płatności |  |
| T0064 | etykieta | Moderacja |  |
| T0065 | etykieta | Ustawienia |  |
| T0066 | etykieta dla czytnika ekranu | Sekcje panelu admina |  |

### `src/app/admin/lekcje/[id]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0067 | etykieta | Admin: lekcja |  |
| T0068 | tekst | Lekcje | […] Lekcje |
| T0069 | napis | z pakietu |  |
| T0070 | tekst | Korepetytor: | Korepetytor: [{lesson.tutor?.display_name}] · Uczeń: {lesson.student?.first_name} · Płaci: {payerId ? ( <Link href={`/admin/uzytkown} |
| T0071 | tekst | · Uczeń: | Korepetytor: [{lesson.tutor?.display_name}] · Uczeń: {lesson.student?.first_name} · Płaci: {payerId ? ( <Link href={`/admin/uzytkown} |
| T0072 | tekst | · Płaci: | Korepetytor: [{lesson.tutor?.display_name}] · Uczeń: {lesson.student?.first_name} · Płaci: {payerId ? ( <Link href={`/admin/uzytkown} |
| T0073 | tekst | Cena | Cena {formatPLN(lesson.price)} · prowizja {formatPLN(lesson.platform_fee ?? 0)} · dla korepetytora {formatPLN(lesson.tutor_net ?? 0)} |
| T0074 | tekst | · prowizja | Cena {formatPLN(lesson.price)} · prowizja {formatPLN(lesson.platform_fee ?? 0)} · dla korepetytora {formatPLN(lesson.tutor_net ?? 0)} |
| T0075 | tekst | · dla korepetytora | Cena {formatPLN(lesson.price)} · prowizja {formatPLN(lesson.platform_fee ?? 0)} · dla korepetytora {formatPLN(lesson.tutor_net ?? 0)} |
| T0076 | tekst | Wiadomość przy rezerwacji: „ | Wiadomość przy rezerwacji: „{lesson.booking.notes}” |
| T0077 | tekst | Pieniądze |  |
| T0078 | tekst | Płatność | Płatność {formatPLN(payment.amount)} · {payment.status} · {payment.method ?? "brak"} {payment.needs_attention && <Badge varian} […] [{payment.stripe_payment_intent_id}] |
| T0079 | tekst | wymaga uwagi |  |
| T0080 | tekst | Brak płatności | Brak płatności{lesson.package_purchase_id ? " (lekcja z}. |
| T0081 | napis | (lekcja z pakietu) |  |
| T0082 | tekst | Zwrot | Zwrot {formatPLN(r.amount)} · {r.reason ?? "brak"} · {formatLessonTime(r.created_at)} |
| T0083 | tekst | Wypłata | Wypłata {formatPLN(transfer.amount)} · {transfer.status} · {formatLessonTime(transfer.created_at)} |
| T0084 | tekst | Historia statusów |  |
| T0085 | tekst | Zgłoszenia problemu |  |
| T0086 | napis | · zwrot {formatPLN(d.resolution_amount)} |  |
| T0087 | tekst | Rozstrzygnij w Sporach |  |
| T0088 | tekst | Czat rodzica z korepetytorem (ostatnie 50) |  |
| T0089 | tekst | Brak wiadomości. |  |
| T0090 | napis | · ukryto kontakt |  |
| T0091 | napis | · ZGŁOSZONA |  |
| T0092 | tekst | Ręczna zmiana statusu |  |
| T0093 | tekst | Zmienia tylko status i historię, bez zwrotów ani wypłat w Stripe. Komentarz trafia do historii lekcji i logu audytu. |  |
| T0094 | pytanie potwierdzające | Zmienić status lekcji ręcznie? |  |
| T0095 | tekst | Nowy status |  |
| T0096 | tekst | Wybierz… |  |
| T0097 | tekst | Komentarz (obowiązkowy) |  |
| T0098 | tekst | Zmień status |  |

### `src/app/admin/lekcje/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0099 | napis | use server |  |
| T0100 | komunikat błędu | Wybierz status. |  |
| T0101 | komunikat błędu | Komentarz jest obowiązkowy (min. 5 znaków). |  |
| T0102 | komunikat błędu | Ten termin koliduje z inną lekcją korepetytora. |  |
| T0103 | komunikat błędu | Nie udało się zmienić statusu ({error.message}). |  |
| T0104 | komunikat | Status zmieniony. Pamiętaj: pieniądze (zwrot, wypłata) ruszasz osobno, w Sporach albo Płatnościach. |  |

### `src/app/admin/lekcje/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0105 | etykieta | Admin: lekcje |  |
| T0106 | etykieta | Nadchodzące |  |
| T0107 | etykieta | Przeszłe |  |
| T0108 | tekst | Lekcje |  |
| T0109 | etykieta dla czytnika ekranu | Status |  |
| T0110 | tekst | Wszystkie statusy |  |
| T0111 | etykieta dla czytnika ekranu | Kiedy |  |
| T0112 | tekst | Kiedykolwiek |  |
| T0113 | tekst | Filtruj |  |
| T0114 | tekst | Wyników: | Wyników: {count ?? 0} |
| T0115 | napis | próbna |  |
| T0116 | tekst | Brak lekcji. |  |

### `src/app/admin/moderacja/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0117 | napis | use server |  |
| T0118 | napis | Zgłoszenie zamknięte. |  |
| T0119 | napis | próby kontaktu przejrzane |  |
| T0120 | napis | Oznaczono jako przejrzane. |  |
| T0121 | komunikat błędu | Podaj powód ukrycia (min. 5 znaków). |  |
| T0122 | napis | Opinia ukryta, średnia przeliczona. |  |
| T0123 | napis | Opinia przywrócona. |  |
| T0124 | napis | Zgłoszenie zamknięte. |  |

### `src/app/admin/moderacja/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0125 | etykieta | Admin: moderacja |  |
| T0126 | tekst | Moderacja |  |
| T0127 | tekst | Zgłoszone wiadomości ( | Zgłoszone wiadomości ({reported?.length ?? 0}) |
| T0128 | tekst | Priorytet: zgłoszenia dotyczą bezpieczeństwa (m.in. małoletnich). Sprawdź całą rozmowę. |  |
| T0129 | tekst | Brak zgłoszeń. |  |
| T0130 | tekst | Od: | Od: [{m.sender?.full_name}] ({m.sender?.role}) · {formatLessonTime(m.created_at)} · zgłosił(a) {m.reporter?.full_name ?? "brak"} |
| T0131 | tekst | · zgłosił(a) | Od: [{m.sender?.full_name}] ({m.sender?.role}) · {formatLessonTime(m.created_at)} · zgłosił(a) {m.reporter?.full_name ?? "brak"} |
| T0132 | tekst | Cała rozmowa |  |
| T0133 | placeholder | Notatka (opcjonalnie) |  |
| T0134 | etykieta dla czytnika ekranu | Notatka |  |
| T0135 | tekst | Zamknij zgłoszenie |  |
| T0136 | tekst | Zgłoszone opinie ( | Zgłoszone opinie ({reviews?.length ?? 0}) |
| T0137 | tekst | Brak zgłoszeń. |  |
| T0138 | tekst | (bez treści) |  |
| T0139 | napis | · ukryta |  |
| T0140 | placeholder | Powód (wymagany przy ukryciu) |  |
| T0141 | etykieta dla czytnika ekranu | Powód |  |
| T0142 | tekst | Ukryj |  |
| T0143 | tekst | Zostaw |  |
| T0144 | tekst | Próby podania kontaktu przed 1. lekcją ( | Próby podania kontaktu przed 1. lekcją ({attempts.length} osób) |
| T0145 | tekst | osób) | Próby podania kontaktu przed 1. lekcją ({attempts.length} osób) |
| T0146 | tekst | Kontakt został już ukryty automatycznie. Kilka prób od jednej osoby to sygnał, że chce ominąć płatność w aplikacji. |  |
| T0147 | tekst | Brak. |  |
| T0148 | tekst | · ostatnio | {a.role} · ostatnio {formatLessonTime(a.last)} |
| T0149 | tekst | Przejrzane |  |
| T0150 | tekst | Ukryte opinie |  |
| T0151 | tekst | Przywróć |  |

### `src/app/admin/moderacja/rozmowa/[id]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0152 | etykieta | Admin: rozmowa |  |
| T0153 | tekst | Moderacja | […] Moderacja |
| T0154 | napis | Kontakt odblokowany (była opłacona lekcja). |  |
| T0155 | napis | Kontakt ukryty, bo nie było jeszcze opłaconej lekcji. |  |
| T0156 | napis | · ukryto kontakt |  |
| T0157 | napis | · ZGŁOSZONA |  |
| T0158 | tekst | Brak wiadomości. |  |

### `src/app/admin/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0159 | etykieta | Admin: przegląd |  |
| T0160 | etykieta | 7 dni |  |
| T0161 | etykieta | 30 dni |  |
| T0162 | etykieta | 90 dni |  |
| T0163 | etykieta | Rok |  |
| T0164 | napis | brak danych |  |
| T0165 | tekst | Przegląd |  |
| T0166 | etykieta dla czytnika ekranu | Okres |  |
| T0167 | tekst | Pieniądze |  |
| T0168 | etykieta | GMV (wpłaty − zwroty) |  |
| T0169 | napis | {s.payments ?? 0} płatności |  |
| T0170 | etykieta | Przychód platformy |  |
| T0171 | napis | prowizja {formatPLN(s.platform_fee ?? 0)} − Stripe ~{formatPLN(s.stripe_cost_estimate ?? 0)} |  |
| T0172 | etykieta | Dla korepetytorów |  |
| T0173 | komunikat | z lekcji odbytych w okresie |  |
| T0174 | etykieta | Zwroty |  |
| T0175 | tekst | Koszt Stripe to szacunek z ustawienia | Koszt Stripe to szacunek z ustawienia [stripe_fee_estimate]. Abonamenty Pro liczy Stripe (aktywnych: {s.pro_tutors ?? 0}). |
| T0176 | tekst | Ruch |  |
| T0177 | etykieta | Aktywni korepetytorzy |  |
| T0178 | napis | {s.tutors_with_lessons ?? 0} z lekcjami w okresie |  |
| T0179 | etykieta | Aktywni uczniowie |  |
| T0180 | komunikat | z lekcją w okresie |  |
| T0181 | etykieta | Rezerwacje opłacone |  |
| T0182 | napis | {s.abandoned ?? 0} porzuconych płatności |  |
| T0183 | etykieta | Odwołania |  |
| T0184 | napis | {s.cancelled ?? 0} lekcji |  |
| T0185 | etykieta | Próbna → stały uczeń |  |
| T0186 | napis | {s.trial_converted ?? 0} z {s.trial_pairs ?? 0} par |  |
| T0187 | tekst | Zadania w tle |  |
| T0188 | tekst | Obciążenia serii, wygasanie pakietów, wypłaty 48 h po lekcji i wysyłka e-maili. Po wdrożeniu uruchamia je pg_cron (README, sekcja „Wdrożenie”), a lokalnie ten przycisk. |  |
| T0189 | tekst | Uruchom zadania teraz |  |
| T0190 | napis | jeszcze nie działało |  |
| T0191 | tekst | Brak pg_cron w tej bazie. |  |
| T0192 | tekst | Zadania wymagające Stripe/e-maili ( | Zadania wymagające Stripe/e-maili ([korki-app-*]) nie są jeszcze zaplanowane. Po wdrożeniu uruchom [scripts/schedule-cron.mts]. |
| T0193 | tekst | ) nie są jeszcze zaplanowane. Po wdrożeniu uruchom | Zadania wymagające Stripe/e-maili ([korki-app-*]) nie są jeszcze zaplanowane. Po wdrożeniu uruchom [scripts/schedule-cron.mts]. |
| T0194 | tekst | Ostatnie błędy wywołań aplikacji: | Ostatnie błędy wywołań aplikacji: {httpErrors.length} (np. {httpErrors[0].status_code ?? httpErrors[}). Sprawdź CRON_SECRET w Vercelu. |
| T0195 | tekst | ). Sprawdź CRON_SECRET w Vercelu. | Ostatnie błędy wywołań aplikacji: {httpErrors.length} (np. {httpErrors[0].status_code ?? httpErrors[}). Sprawdź CRON_SECRET w Vercelu. |
| T0196 | tekst | Ostatnie działania adminów |  |
| T0197 | tekst | Jeszcze nic. |  |

### `src/app/admin/platnosci/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0198 | napis | use server |  |
| T0199 | komunikat błędu | Komentarz jest obowiązkowy (min. 5 znaków). |  |
| T0200 | komunikat | Oznaczono jako rozwiązane. |  |
| T0201 | komunikat błędu | Ta płatność nie ma płatności w Stripe. |  |
| T0202 | komunikat błędu | Podaj poprawną kwotę. |  |
| T0203 | komunikat błędu | Najwyżej {formatPLN(remaining)} (reszta już zwrócona). |  |
| T0204 | komunikat błędu | Stripe odmówił zwrotu: {e instanceof Error ? e.message : "nieznany błąd"} |  |
| T0205 | komunikat | Zwrócono {formatPLN(amount)}. Status lekcji zmień ręcznie, jeśli trzeba (Lekcje). |  |
| T0206 | napis | Już było przetworzone. |  |
| T0207 | napis | Przetworzono. |  |
| T0208 | komunikat błędu | Nie udało się: {e instanceof Error ? e.message : "nieznany błąd"} |  |

### `src/app/admin/platnosci/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0209 | etykieta | Admin: płatności |  |
| T0210 | napis | Stripe niedostępny |  |
| T0211 | tekst | Płatności |  |
| T0212 | tekst | Wymagają uwagi ( | Wymagają uwagi ({attention?.length ?? 0}) |
| T0213 | tekst | Np. spóźniona płatność za wygasłą blokadę, nieudany automatyczny zwrot, spór bankowy (chargeback). |  |
| T0214 | tekst | Nic nie czeka. |  |
| T0215 | tekst | Lekcja | Lekcja {formatLessonTime(l.starts_at)} ({l.status}) |
| T0216 | pytanie potwierdzające | Zlecić zwrot w Stripe? Tego nie da się cofnąć. |  |
| T0217 | placeholder | Kwota zł (puste = całość) |  |
| T0218 | etykieta dla czytnika ekranu | Kwota zwrotu |  |
| T0219 | placeholder | Komentarz |  |
| T0220 | tekst | Zwróć w Stripe |  |
| T0221 | placeholder | Co zrobiono? |  |
| T0222 | etykieta dla czytnika ekranu | Komentarz |  |
| T0223 | tekst | Oznacz jako rozwiązane |  |
| T0224 | tekst | Ostatnie płatności |  |
| T0225 | etykieta dla czytnika ekranu | Status |  |
| T0226 | tekst | Wszystkie |  |
| T0227 | tekst | Filtruj |  |
| T0228 | napis | · {p.lessons.length} lekcji |  |
| T0229 | tekst | Brak. |  |
| T0230 | tekst | Zwroty |  |
| T0231 | tekst | Brak. |  |
| T0232 | tekst | Wypłaty dla korepetytorów |  |
| T0233 | tekst | Brak. |  |
| T0234 | tekst | Konta Stripe Connect korepetytorów |  |
| T0235 | napis | dane podane |  |
| T0236 | napis | dane niepełne |  |
| T0237 | napis | wypłaty aktywne |  |
| T0238 | napis | wypłaty wyłączone |  |
| T0239 | tekst | Żaden korepetytor nie podłączył Stripe. |  |
| T0240 | tekst | Webhooki Stripe bez śladu w bazie (3 dni) |  |
| T0241 | tekst | Zdarzenia, których nie zapisał webhook. Lokalnie (bez | Zdarzenia, których nie zapisał webhook. Lokalnie (bez [stripe listen]) to normalne, bo płatności potwierdza powrót z Checkout. „Przetwórz” uruchamia ten sam kod co webhook; jest bezpieczne do powtórzenia. |
| T0242 | tekst | stripe listen |  |
| T0243 | tekst | ) to normalne, bo płatności potwierdza powrót z Checkout. „Przetwórz” uruchamia ten sam kod co webhook; jest bezpieczne do powtórzenia. | Zdarzenia, których nie zapisał webhook. Lokalnie (bez [stripe listen]) to normalne, bo płatności potwierdza powrót z Checkout. „Przetwórz” uruchamia ten sam kod co webhook; jest bezpieczne do powtórzenia. |
| T0244 | tekst | Stripe: | Stripe: {events.error} |
| T0245 | tekst | Przetwórz |  |
| T0246 | tekst | Wszystko przetworzone. |  |

### `src/app/admin/spory/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0247 | napis | use server |  |
| T0248 | komunikat błędu | Wybierz decyzję. |  |
| T0249 | komunikat błędu | Uzasadnienie jest obowiązkowe (min. 5 znaków). |  |

### `src/app/admin/spory/admin-forms.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0250 | napis | use client |  |
| T0251 | etykieta | Pełny zwrot dla rodzica |  |
| T0252 | etykieta | Korepetytor nie przyszedł (zwrot + ostrzeżenie) |  |
| T0253 | etykieta | Częściowy zwrot, reszta dla korepetytora |  |
| T0254 | etykieta | Zgłoszenie bezzasadne, wypłata dla korepetytora |  |
| T0255 | tekst | Decyzja |  |
| T0256 | tekst | Wybierz… |  |
| T0257 | tekst | Kwota zwrotu (zł) |  |
| T0258 | tekst | Uzasadnienie (trafi do historii lekcji) |  |
| T0259 | napis | Zapisywanie… |  |
| T0260 | napis | Zapisz decyzję |  |

### `src/app/admin/spory/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0261 | etykieta | Spory |  |
| T0262 | etykieta | Korepetytor nie przyszedł |  |
| T0263 | etykieta | Lekcja nie odbyła się tak, jak powinna |  |
| T0264 | etykieta | Problemy techniczne |  |
| T0265 | etykieta | Inny powód |  |
| T0266 | tekst | Spory |  |
| T0267 | tekst | Otwarte spory ( | Otwarte spory ({disputes?.length ?? 0}) |
| T0268 | tekst | Brak otwartych sporów. |  |
| T0269 | tekst | Zgłosił(a): | Zgłosił(a): {d.opener?.full_name} · {formatLessonTime(d.created_at)} |
| T0270 | tekst | Lekcja: | Lekcja: {d.lesson ? formatLessonTime(d.lesson.sta} · {d.lesson?.tutor?.display_name} · {d.lesson?.student?.first_name} {d.lesson && ( <> {" · "} <Link href={`/a} |
| T0271 | tekst | szczegóły i czat |  |
| T0272 | tekst | Cena | Cena {formatPLN(d.lesson?.price ?? 0)} · dla korepetytora {formatPLN(d.lesson?.tutor_net ?? 0)} {!d.lesson?.tutor?.payouts_enabled && " ·} |
| T0273 | tekst | · dla korepetytora | Cena {formatPLN(d.lesson?.price ?? 0)} · dla korepetytora {formatPLN(d.lesson?.tutor_net ?? 0)} {!d.lesson?.tutor?.payouts_enabled && " ·} |
| T0274 | napis | · korepetytor bez aktywnych wypłat Stripe |  |

### `src/app/admin/ustawienia/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0275 | napis | use server |  |
| T0276 | komunikat błędu | Komentarz jest obowiązkowy (min. 5 znaków). |  |
| T0277 | komunikat błędu | To nie jest poprawny JSON (np. 24, null, {"4": 5}). |  |
| T0278 | komunikat błędu | Nie ma takiego ustawienia. |  |
| T0279 | komunikat błędu | Wartość musi być typu {before} (jak dotąd). |  |
| T0280 | komunikat błędu | Liczba musi być nieujemna. |  |
| T0281 | komunikat błędu | Nie udało się zapisać. |  |
| T0282 | komunikat | Zapisano. Nowa wartość działa od następnej operacji. |  |

### `src/app/admin/ustawienia/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0283 | etykieta | Admin: ustawienia |  |
| T0284 | tekst | Ustawienia |  |
| T0285 | tekst | Wartości w JSON. Kwoty w groszach, stawki w punktach bazowych (1500 = 15%). Każda zmiana trafia do logu z komentarzem. |  |
| T0286 | napis | Wartość {s.key} |  |
| T0287 | napis | Wartość {s.key} |  |
| T0288 | placeholder | Dlaczego zmieniasz? |  |
| T0289 | etykieta dla czytnika ekranu | Komentarz |  |
| T0290 | tekst | Zapisz |  |
| T0291 | tekst | Historia zmian |  |
| T0292 | tekst | Brak zmian. |  |
| T0293 | tekst | , powód: | [{l.target_id}]: [{JSON.stringify(d.before)}] → [{JSON.stringify(d.after)}], powód: {l.comment} [({l.actor?.full_name ?? "system"}, {formatLessonTime(l.created_at)})] |

### `src/app/admin/uzytkownicy/[id]/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0294 | etykieta | Admin: konto |  |
| T0295 | etykieta | nie zgłoszono |  |
| T0296 | etykieta | czeka na decyzję |  |
| T0297 | etykieta | poproszono o poprawkę |  |
| T0298 | tekst | Użytkownicy | […] Użytkownicy |
| T0299 | tekst | Telefon |  |
| T0300 | tekst | Konto od |  |
| T0301 | tekst | Ostatnie logowanie |  |
| T0302 | tekst | Zgoda marketingowa |  |
| T0303 | tekst | Profil korepetytora |  |
| T0304 | tekst | Status: | Status: [{tutor.status}] · plan {tutor.plan} · [profil publiczny] |
| T0305 | tekst | · plan | Status: [{tutor.status}] · plan {tutor.plan} · [profil publiczny] |
| T0306 | tekst | profil publiczny |  |
| T0307 | tekst | Weryfikacja: | Weryfikacja: {VERIFICATION_LABELS[verification?.status} {verification?.review_note && <span class} {tutor.is_super && " · Superkorepetytor"} |
| T0308 | napis | · Superkorepetytor |  |
| T0309 | tekst | Stripe: | Stripe: {tutor.stripe_account_id ? (tutor.payouts} · ocena {tutor.rating_avg ?? "brak"} ({tutor.rating_count}) · odwołania: {tutor.cancellation_count} |
| T0310 | napis | wypłaty aktywne |  |
| T0311 | napis | konto niedokończone |  |
| T0312 | napis | niepodłączony |  |
| T0313 | tekst | · ocena | Stripe: {tutor.stripe_account_id ? (tutor.payouts} · ocena {tutor.rating_avg ?? "brak"} ({tutor.rating_count}) · odwołania: {tutor.cancellation_count} |
| T0314 | tekst | ) · odwołania: | Stripe: {tutor.stripe_account_id ? (tutor.payouts} · ocena {tutor.rating_avg ?? "brak"} ({tutor.rating_count}) · odwołania: {tutor.cancellation_count} |
| T0315 | tekst | Uczniowie na koncie |  |
| T0316 | napis | · ma konto podglądu |  |
| T0317 | tekst | Ostatnie lekcje |  |
| T0318 | tekst | Brak. |  |
| T0319 | napis | Odwieszenie |  |
| T0320 | napis | Zawieszenie |  |
| T0321 | tekst | Rola |  |
| T0322 | tekst | Konto dziecka. Rolą zarządza rodzic. |  |
| T0323 | tekst | Hasło |  |
| T0324 | tekst | Jednorazowy link do ustawienia nowego hasła. Przekaż go użytkownikowi. |  |
| T0325 | tekst | Historia działań adminów |  |
| T0326 | tekst | Brak. |  |

### `src/app/admin/uzytkownicy/[id]/user-forms.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0327 | napis | use client |  |
| T0328 | napis | Zawiesić konto? Użytkownik zostanie wylogowany i nie zaloguje się ponownie. |  |
| T0329 | tekst | Powód (do logu) |  |
| T0330 | napis | Odwieś konto |  |
| T0331 | napis | Zawieś konto |  |
| T0332 | etykieta | Rodzic |  |
| T0333 | etykieta | Uczeń 18+ |  |
| T0334 | etykieta | Korepetytor |  |
| T0335 | etykieta | Admin |  |
| T0336 | pytanie potwierdzające | Zmienić rolę konta? |  |
| T0337 | tekst | Nowa rola |  |
| T0338 | tekst | Powód (do logu) |  |
| T0339 | tekst | Zmień rolę |  |
| T0340 | napis | Generowanie… |  |
| T0341 | napis | Wygeneruj link do ustawienia hasła |  |
| T0342 | etykieta dla czytnika ekranu | Link do resetu hasła |  |
| T0343 | etykieta dla czytnika ekranu | Kopiuj link |  |
| T0344 | napis | Skopiowano. |  |

### `src/app/admin/uzytkownicy/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0345 | napis | use server |  |
| T0346 | komunikat błędu | Podaj powód (min. 5 znaków). Zapiszemy go w logu audytu. |  |
| T0347 | komunikat błędu | Nie możesz zawiesić własnego konta. |  |
| T0348 | komunikat błędu | Nie udało się zawiesić konta. |  |
| T0349 | komunikat | Konto zawieszone. Przyszłych lekcji nie odwołujemy automatycznie. Sprawdź je w zakładce Lekcje. |  |
| T0350 | komunikat | Konto odwieszone. |  |
| T0351 | komunikat błędu | Wybierz rolę. |  |
| T0352 | komunikat błędu | Nie zmieniaj roli własnego konta. |  |
| T0353 | komunikat błędu | Konto ma już tę rolę. |  |
| T0354 | komunikat błędu | Kontem dziecka zarządza rodzic, więc nie zmieniamy mu roli. |  |
| T0355 | komunikat błędu | Nie udało się zmienić roli. |  |
| T0356 | komunikat | Rola zmieniona. Użytkownik zobaczy nowy panel po ponownym zalogowaniu. |  |
| T0357 | komunikat błędu | Konto nie ma adresu e-mail. |  |
| T0358 | komunikat błędu | Nie udało się wygenerować linku. |  |
| T0359 | komunikat | Link gotowy. Przekaż go użytkownikowi. Działa raz, przez około godzinę. |  |

### `src/app/admin/uzytkownicy/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0360 | etykieta | Admin: użytkownicy |  |
| T0361 | napis | id.in.({byEmail.slice(0, 200).join(",")}) |  |
| T0362 | tekst | Użytkownicy |  |
| T0363 | placeholder | Imię, nazwisko lub e-mail |  |
| T0364 | etykieta dla czytnika ekranu | Szukaj |  |
| T0365 | etykieta dla czytnika ekranu | Rola |  |
| T0366 | tekst | Wszystkie role |  |
| T0367 | tekst | tylko zawieszeni | […] tylko zawieszeni |
| T0368 | tekst | Szukaj |  |
| T0369 | tekst | Wyników: | Wyników: {count ?? 0} |
| T0370 | napis | brak e-maila |  |
| T0371 | tekst | Nic nie znaleziono. |  |

### `src/app/admin/weryfikacja/actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0372 | napis | use server |  |
| T0373 | komunikat błędu | Wybierz decyzję. |  |
| T0374 | komunikat błędu | Napisz korepetytorowi, co jest nie tak (min. 5 znaków). |  |
| T0375 | komunikat błędu | Nie udało się zapisać decyzji. |  |
| T0376 | napis | Zaakceptowano. Znaczek jest już na profilu. |  |
| T0377 | napis | Zapisano. Korepetytor dostanie e-mail. |  |

### `src/app/admin/weryfikacja/dokument/[tutorId]/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0378 | napis | Forbidden |  |
| T0379 | napis | Not found |  |
| T0380 | napis | Not found |  |
| T0381 | napis | Not found |  |

### `src/app/admin/weryfikacja/page.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0382 | etykieta | Admin: weryfikacja |  |
| T0383 | etykieta | zweryfikowany |  |
| T0384 | etykieta | poprawka |  |
| T0385 | etykieta | odrzucony |  |
| T0386 | napis | tutor_id, status, review_note, submitted_at, reviewed_at, tutor:tutors(slug, display_name, photo_url, bio, city, status, profile:profiles(full_name)) |  |
| T0387 | tekst | Weryfikacja |  |
| T0388 | tekst | Profile aktywują się same po kreatorze. Tu nadajesz znaczek „Zweryfikowany” po sprawdzeniu tożsamości i zaświadczenia z rejestru. |  |
| T0389 | tekst | Do sprawdzenia ( | Do sprawdzenia ({queue?.length ?? 0}) |
| T0390 | tekst | Kolejka pusta. |  |
| T0391 | tekst | Wysłano | Wysłano {v.submitted_at && formatLessonTime(v.sub} |
| T0392 | tekst | Otwórz dokument | […] Otwórz dokument |
| T0393 | tekst | Profil |  |
| T0394 | tekst | Konto |  |
| T0395 | tekst | Decyzja |  |
| T0396 | tekst | Akceptuj i nadaj znaczek |  |
| T0397 | tekst | Poproś o poprawkę |  |
| T0398 | tekst | Odrzuć |  |
| T0399 | tekst | Powód (wymagany przy poprawce/odrzuceniu) |  |
| T0400 | tekst | Zapisz |  |
| T0401 | tekst | Ostatnie decyzje |  |
| T0402 | tekst | Brak. |  |

## E-maile

### `src/lib/notifications/send.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1500 | napis | Lekcja |  |
| T1501 | napis | Online |  |
| T1502 | napis | {BRAND_NAME} <onboarding@resend.dev> |  |
| T1503 | komunikat błędu | HTTP {res.status}: {(await res.text()).slice(0, 300)} |  |
| T1504 | napis | brak szablonu |  |
| T1505 | napis | brak adresu e-mail |  |

### `src/lib/notifications/templates.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1506 | napis | {c.appUrl}/{c.recipientIsTutor ? "tutor" : "panel"}/lekcje/{c.lessonId} |  |
| T1507 | napis | <!doctype html><html lang="pl"><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#111;max-width:560px;margin:0 auto;padding:24px"> <p style="font-weight:700;font-size:18px;margin:0 0 16px">{BRAND_NAME}</p> {paragraphs.map((p) => `<p>${escape(p)}</p>`).join("\n")} {cta ? `<p><a href="${cta.href}" style="display:inline-block;background:#111;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">${escape(cta.label)}</a></p>` : ""} <p style="color:#777;font-size:12px;margin-top:32px">To wiadomość automatyczna, nie odpowiadaj na nią.</p> </body></html> |  |
| T1508 | napis | Cześć {c.recipientName}, |  |
| T1509 | napis | Lekcja zarezerwowana: {line} |  |
| T1510 | napis | Rezerwacja opłacona: {line}. |  |
| T1511 | napis | W załączniku jest plik .ics. Kliknij go, żeby dodać lekcję do kalendarza. |  |
| T1512 | etykieta | Szczegóły lekcji |  |
| T1513 | napis | Nowa lekcja: {line} |  |
| T1514 | napis | Masz nową, opłaconą lekcję: {line}. |  |
| T1515 | napis | Pieniądze trafią do Ciebie 48 h po lekcji. |  |
| T1516 | etykieta | Otwórz lekcję |  |
| T1517 | napis | Przypomnienie: lekcja {c.hours === 1 ? "za godzinę" : "jutro"} |  |
| T1518 | napis | Przypominamy o lekcji: {line}. |  |
| T1519 | napis | Link do lekcji online pojawi się 10 minut przed startem. |  |
| T1520 | etykieta | Szczegóły lekcji |  |
| T1521 | napis | Lekcja odwołana: {line} |  |
| T1522 | napis | Lekcja {line} została odwołana. |  |
| T1523 | napis | Termin wrócił do Twojego kalendarza. |  |
| T1524 | napis | Jeśli należy Ci się zwrot, trafi na konto w ciągu kilku dni roboczych. |  |
| T1525 | etykieta | Szczegóły |  |
| T1526 | napis | Nowy termin lekcji: {line} |  |
| T1527 | napis | Korepetytor zaakceptował zmianę terminu. Nowy termin: {line}. |  |
| T1528 | etykieta | Szczegóły lekcji |  |
| T1529 | napis | Późne odwołanie: {line} |  |
| T1530 | napis | Uczeń odwołał lekcję {line} po terminie bezpłatnego odwołania. Zgodnie z Twoimi zasadami lekcja jest płatna. Wypłata jak zwykle 48 h po planowanym końcu. |  |
| T1531 | napis | Jak poszła lekcja? {line} |  |
| T1532 | napis | Zaznacz, czy lekcja się odbyła, i dodaj krótką notatkę dla rodzica. Rodzice to doceniają, a Ty jesteś wyżej w wynikach wyszukiwania. |  |
| T1533 | etykieta | Oznacz lekcję |  |
| T1534 | napis | Notatka z lekcji: {line} |  |
| T1535 | napis | Korepetytor dodał notatkę z lekcji {line}: temat, zadanie domowe i ocenę postępów. |  |
| T1536 | etykieta | Zobacz notatkę |  |
| T1537 | napis | Jak oceniasz lekcję z {c.tutorName ?? "korepetytorem"}? |  |
| T1538 | napis | Twoja opinia o lekcji {line} pomoże innym rodzicom wybrać korepetytora. |  |
| T1539 | etykieta | Wystaw opinię |  |
| T1540 | napis | Wypłata: {formatPLN(c.amount ?? 0)} |  |
| T1541 | napis | Przelaliśmy {formatPLN(c.amount ?? 0)} za lekcję {line}. Pieniądze trafią na Twoje konto bankowe w zwykłym terminie wypłat Stripe. |  |
| T1542 | etykieta | Finanse |  |
| T1543 | napis | Masz nową wiadomość |  |
| T1544 | napis | Czeka na Ciebie nieprzeczytana wiadomość. |  |
| T1545 | etykieta | Przeczytaj |  |
| T1546 | napis | Pakiet lekcji się kończy |  |
| T1547 | napis | W pakiecie {c.subject ? `(${c.subject}) ` : ""}{plural(c.packageLeft ?? 0, "została", "zostały", "zostało")} {lessonsCount(c.packageLeft ?? 0)}, ważny do {c.packageValidUntil ? formatLessonTime(c.packageValidUntil) : ""}. Za lekcje niewykorzystane do tego dnia oddamy pieniądze proporcjonalnie. |  |
| T1548 | etykieta | Moje lekcje |  |
| T1549 | napis | Opłać lekcję z serii: {line} |  |
| T1550 | napis | Lekcja {line} czeka na płatność ({formatPLN(c.amount ?? 0)}). Jeśli nie zapłacisz do 24 h przed lekcją, termin wróci do korepetytora. |  |
| T1551 | etykieta | Opłać lekcję |  |
| T1552 | napis | Nowy spór: {line} |  |
| T1553 | napis | Rodzic zgłosił problem z lekcją {line} ({c.reason ?? ""}). Wypłata jest wstrzymana do decyzji. |  |
| T1554 | etykieta | Otwórz spory |  |
| T1555 | napis | Masz znaczek „Zweryfikowany” |  |
| T1556 | napis | Sprawdziliśmy Twoje dokumenty. Znaczek widać już w wynikach wyszukiwania i na Twoim profilu. |  |
| T1557 | etykieta | Mój profil |  |
| T1558 | napis | Weryfikacja: potrzebna poprawka |  |
| T1559 | napis | Weryfikacja odrzucona |  |
| T1560 | napis | Uwagi zespołu: {c.note ?? "brak"} |  |
| T1561 | napis | Możesz wgrać nowy dokument w dowolnej chwili. |  |
| T1562 | etykieta | Wgraj dokument |  |

## Wspólne elementy (nagłówek, menu, karty)

### `src/components/account-menu.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1311 | napis | use client |  |
| T1312 | napis | Konto |  |
| T1313 | etykieta dla czytnika ekranu | Menu konta |  |
| T1314 | napis | Konto |  |
| T1315 | tekst | Moje konto | […] Moje konto |
| T1316 | tekst | Płatności | […] Płatności |
| T1317 | tekst | Finanse | […] Finanse |
| T1318 | tekst | Plan i wypłaty | […] Plan i wypłaty |
| T1319 | napis | Wylogowywanie… |  |
| T1320 | napis | Wyloguj |  |

### `src/components/action-form.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1321 | napis | use client |  |

### `src/components/app-nav.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1322 | napis | use client |  |
| T1323 | etykieta dla czytnika ekranu | Główna nawigacja |  |
| T1324 | etykieta dla czytnika ekranu | Nawigacja |  |
| T1325 | podpowiedź | Wkrótce |  |

### `src/components/nav-config.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1326 | etykieta | Pulpit |  |
| T1327 | etykieta | Kalendarz |  |
| T1328 | etykieta | Uczniowie |  |
| T1329 | etykieta | Wiadomości |  |
| T1330 | etykieta | Profil |  |
| T1331 | etykieta | Przegląd |  |
| T1332 | etykieta | Użytkownicy |  |
| T1333 | etykieta | Lekcje |  |
| T1334 | etykieta | Płatności |  |
| T1335 | etykieta | Moderacja |  |
| T1336 | etykieta | Moje lekcje |  |
| T1337 | etykieta | Lekcje |  |
| T1338 | etykieta | Szukaj |  |
| T1339 | etykieta | Wiadomości |  |
| T1340 | etykieta | Lekcje |  |
| T1341 | etykieta | Dzieci |  |
| T1342 | etykieta | Szukaj |  |
| T1343 | etykieta | Wiadomości |  |

### `src/components/page-skeleton.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1344 | etykieta dla czytnika ekranu | Ładowanie |  |

### `src/components/pagination.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1345 | etykieta dla czytnika ekranu | Strony wyników |  |
| T1346 | tekst | Poprzednia |  |
| T1347 | tekst | Strona | Strona {page} z {pageCount} |
| T1348 | tekst | Następna |  |

### `src/components/public-header.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1349 | tekst | Szukaj |  |
| T1350 | tekst | Mój panel |  |
| T1351 | tekst | Zaloguj |  |
| T1352 | tekst | Załóż konto |  |

### `src/components/rating.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1353 | tekst | Brak opinii |  |

### `src/components/tutor-card.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1354 | tekst | Zweryfikowany | […] Zweryfikowany |
| T1355 | tekst | Superkorepetytor | […] Superkorepetytor |
| T1356 | napis | · {tutor.distance_km.toFixed(1).replace(".", ",")} km |  |
| T1357 | tekst | najbliżej: | […] najbliżej: {formatLessonTime(tutor.next_slot)} |
| T1358 | napis | Darmowa lekcja próbna |  |
| T1359 | napis | Lekcja próbna |  |

### `src/components/tutor-results.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1360 | tekst | Brak korepetytorów dla tych filtrów |  |
| T1361 | napis | Zmień filtry, na przykład cenę albo dni. |  |

## Pozostałe (komunikaty serwera, etykiety statusów)

### `src/app/api/cron/charge-upcoming/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0403 | komunikat błędu | unauthorized |  |

### `src/app/api/cron/expire-holds/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0404 | komunikat błędu | unauthorized |  |

### `src/app/api/cron/expire-packages/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0405 | komunikat błędu | unauthorized |  |

### `src/app/api/cron/release-payouts/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0406 | komunikat błędu | unauthorized |  |

### `src/app/api/cron/send-notifications/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0407 | komunikat błędu | unauthorized |  |

### `src/app/api/ical/[token]/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0408 | napis | Not found |  |
| T0409 | napis | Not found |  |
| T0410 | etykieta | Lekcje {BRAND_NAME} |  |
| T0411 | napis | Lekcja |  |
| T0412 | napis | Online |  |

### `src/app/api/lessons/[id]/ics/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0413 | napis | Not found |  |
| T0414 | napis | Not found |  |
| T0415 | napis | Lekcja |  |
| T0416 | napis | Online |  |

### `src/app/api/stripe/webhook/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0417 | komunikat błędu | not_configured |  |
| T0418 | komunikat błędu | invalid_signature |  |
| T0419 | komunikat błędu | processing_failed |  |

### `src/app/api/tutors/[slug]/slots/route.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0420 | komunikat błędu | invalid_query |  |
| T0421 | komunikat błędu | out_of_range |  |
| T0422 | komunikat błędu | not_found |  |

### `src/app/layout.tsx`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0530 | etykieta | {BRAND_NAME}: korepetycje z rezerwacją i płatnością online |  |
| T0531 | etykieta | Znajdź sprawdzonego korepetytora, zarezerwuj termin i zapłać BLIK-iem. Przypomnienia i zwroty działają same. |  |

### `src/app/manifest.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T0532 | etykieta | Korepetycje z rezerwacją i płatnością online |  |

### `src/lib/admin.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1362 | etykieta | zmiana statusu lekcji |  |
| T1363 | etykieta | weryfikacja zaakceptowana |  |
| T1364 | etykieta | weryfikacja odrzucona |  |
| T1365 | etykieta | prośba o poprawkę dokumentów |  |
| T1366 | etykieta | podgląd dokumentu |  |
| T1367 | etykieta | zawieszenie konta |  |
| T1368 | etykieta | odwieszenie konta |  |
| T1369 | etykieta | zmiana roli |  |
| T1370 | etykieta | link do resetu hasła |  |
| T1371 | etykieta | zmiana ustawienia |  |
| T1372 | etykieta | płatność oznaczona jako rozwiązana |  |
| T1373 | etykieta | zwrot płatności |  |
| T1374 | etykieta | ponowienie webhooka |  |
| T1375 | etykieta | zgłoszenie wiadomości zamknięte |  |
| T1376 | etykieta | opinia ukryta |  |
| T1377 | etykieta | opinia przywrócona |  |
| T1378 | etykieta | zgłoszenie opinii zamknięte |  |
| T1379 | etykieta | decyzja w sporze |  |
| T1380 | etykieta | ręczne uruchomienie zadań |  |

### `src/lib/booking/cancellation.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1381 | komunikat | Ta lekcja z serii nie jest jeszcze opłacona, więc odwołasz ją bez kosztów. |  |
| T1382 | komunikat | Tej lekcji nie można już odwołać. |  |
| T1383 | napis | lekcja wróci do pakietu |  |
| T1384 | napis | dostaniesz pełny zwrot |  |
| T1385 | komunikat | Lekcja zostanie odwołana. Uczeń dostanie powiadomienie. |  |
| T1386 | komunikat | {i.isPackageLesson ? "Lekcja wróci do pakietu ucznia" : "Uczeń dostanie pełny zwrot"}. Odwołanie obniża Twoją pozycję w wynikach wyszukiwania. |  |
| T1387 | komunikat | Lekcja już się zaczęła. Jeśli coś poszło nie tak, zgłoś problem po lekcji. |  |
| T1388 | komunikat | Lekcja próbna była bezpłatna, więc po prostu ją odwołamy. |  |
| T1389 | komunikat | Odwołujesz ponad {i.windowH} h przed lekcją, więc {refundText}. |  |
| T1390 | komunikat | To Twoja pierwsza lekcja z tym korepetytorem. Możesz ją odwołać bez kosztów do {i.firstLessonFreeH} h przed startem ({refundText}). |  |
| T1391 | komunikat | Do lekcji zostało mniej niż {i.windowH} h. Zgodnie z zasadami korepetytora lekcja przepada{i.isPackageLesson ? " (zostaje odliczona z pakietu)" : " i nie ma zwrotu"}. |  |

### `src/lib/booking/lesson-actions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1392 | etykieta | To nie jest Twoja lekcja. |  |
| T1393 | etykieta | To nie jest Twoja lekcja. |  |
| T1394 | etykieta | Lekcja już się zaczęła. |  |
| T1395 | etykieta | Tej lekcji nie można już odwołać. |  |
| T1396 | etykieta | Lekcję można oznaczyć dopiero po jej rozpoczęciu. |  |
| T1397 | etykieta | Ta lekcja jest już oznaczona. |  |
| T1398 | etykieta | Od lekcji minęło już 48 h, więc nie można jej zgłosić. |  |
| T1399 | etykieta | Tej lekcji nie można zgłosić. |  |
| T1400 | etykieta | Bezpłatnej lekcji nie można zgłosić. |  |
| T1401 | etykieta | Czekasz już na odpowiedź w sprawie innego terminu. |  |
| T1402 | etykieta | Tej lekcji nie można już przenieść. |  |
| T1403 | etykieta | Ta prośba została już rozpatrzona. |  |
| T1404 | napis | Ten termin jest już zajęty. |  |
| T1405 | napis | Coś poszło nie tak. Spróbuj ponownie. |  |
| T1406 | komunikat błędu | Nie znaleziono lekcji. |  |
| T1407 | komunikat | Lekcja odwołana. Zwrot zlecimy ręcznie i damy Ci znać. |  |
| T1408 | napis | Lekcja odwołana i wróciła do pakietu. |  |
| T1409 | napis | Lekcja odwołana. Zwrot jest w drodze i dotrze na konto w ciągu kilku dni roboczych. |  |
| T1410 | napis | Lekcja odwołana. Zgodnie z zasadami korepetytor otrzyma zapłatę. |  |
| T1411 | napis | Lekcja odwołana. |  |
| T1412 | napis | Oznaczono jako odbytą. |  |
| T1413 | napis | Oznaczono nieobecność ucznia. |  |
| T1414 | komunikat | Zgłoszenie przyjęte. Wypłata dla korepetytora jest wstrzymana do decyzji zespołu. |  |
| T1415 | komunikat błędu | Nie znaleziono lekcji. |  |
| T1416 | komunikat błędu | Ten termin nie jest wolny. |  |
| T1417 | komunikat | Prośba wysłana. Korepetytor musi zaakceptować nowy termin. |  |
| T1418 | napis | Lekcja przeniesiona. |  |
| T1419 | napis | Prośba odrzucona. |  |
| T1420 | komunikat błędu | Spór nie jest otwarty. |  |
| T1421 | komunikat błędu | Nie znaleziono lekcji. |  |
| T1422 | komunikat błędu | Uzasadnienie decyzji jest obowiązkowe. |  |
| T1423 | komunikat błędu | Kwota częściowego zwrotu musi być większa od zera i mniejsza od ceny lekcji. |  |
| T1424 | komunikat błędu | Korepetytor nie ma jeszcze aktywnych wypłat w Stripe, więc nie można przelać pieniędzy. |  |
| T1425 | komunikat błędu | Stripe nie wykonał operacji. Spróbuj jeszcze raz, powtórzenie jest bezpieczne. |  |
| T1426 | komunikat | Decyzja zapisana. |  |

### `src/lib/booking/start.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1427 | etykieta | Lekcja próbna u tego korepetytora została już wykorzystana. |  |
| T1428 | etykieta | Wybierz jedno ze swoich dzieci. |  |
| T1429 | etykieta | Korepetytor nie prowadzi tego przedmiotu w wybranej formie. |  |
| T1430 | etykieta | Korepetytor nie prowadzi lekcji o tej długości. |  |
| T1431 | etykieta | Rezerwować może tylko konto rodzica lub ucznia 18+. |  |
| T1432 | etykieta | Ten korepetytor nie przyjmuje teraz rezerwacji. |  |
| T1433 | etykieta | Ten termin już minął. |  |
| T1434 | etykieta | Wszystkie lekcje z pakietu są już wykorzystane. |  |
| T1435 | etykieta | Pakiet nie jest aktywny. |  |
| T1436 | etykieta | Pakiet wygasa przed tym terminem. |  |
| T1437 | etykieta | To nie Twój pakiet. |  |
| T1438 | etykieta | Seria musi mieć co najmniej 2 wolne tygodnie. |  |
| T1439 | napis | Ktoś właśnie zarezerwował ten termin. Wybierz inny. |  |
| T1440 | napis | Nie udało się zarezerwować. Spróbuj ponownie. |  |
| T1441 | komunikat błędu | Nie znaleziono oferty tego korepetytora. |  |
| T1442 | napis | {offering.subject?.name ?? "Lekcja"}, {input.duration} min, {offering.tutor.display_name} |  |
| T1443 | komunikat błędu | Ten termin nie jest już dostępny. Wybierz inny. |  |
| T1444 | komunikat błędu | Wybierz pakiet. |  |
| T1445 | komunikat błędu | Płatności są chwilowo niedostępne. Spróbuj później. |  |
| T1446 | komunikat błędu | Korepetytor nie prowadzi lekcji o tej długości. |  |
| T1447 | napis | Nie udało się zarezerwować. |  |
| T1448 | etykieta | Pakiet {lessons} lekcji: {description} |  |
| T1449 | etykieta | 1. lekcja: {when} · ważny {settings.package_validity_days} dni |  |
| T1450 | komunikat błędu | Korepetytor nie prowadzi lekcji o tej długości. |  |
| T1451 | napis | Nie udało się zarezerwować. |  |
| T1452 | napis | Seria {available.length} lekcji: {description} |  |
| T1453 | napis | Lekcja 1 z {available.length} (seria): {description} |  |
| T1454 | napis | Co tydzień od {when} |  |
| T1455 | napis | {when} · kolejne lekcje z zapisanej karty 72 h przed |  |
| T1456 | komunikat błędu | Wybrana lekcja nie jest dostępna w cenniku. |  |
| T1457 | napis | Nie udało się zarezerwować. |  |
| T1458 | etykieta | Lekcja{type === "trial" ? " próbna" : ""}: {description} |  |
| T1459 | etykieta | {a.detail} · {BRAND_NAME} |  |
| T1460 | komunikat błędu | Nie udało się otworzyć płatności. Spróbuj ponownie za chwilę. |  |
| T1461 | komunikat błędu | Nie znaleziono lekcji. |  |
| T1462 | komunikat błędu | Ta lekcja nie czeka na płatność. |  |
| T1463 | komunikat błędu | Nie udało się przygotować płatności. |  |
| T1464 | etykieta | Lekcja z serii: {lesson.booking?.offering?.subject?.name ?? "lekcja"} |  |

### `src/lib/brand.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1465 | napis | Korki |  |

### `src/lib/chat.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1466 | napis | Pisać do korepetytorów może konto rodzica lub ucznia 18+. |  |
| T1467 | napis | Ten korepetytor nie przyjmuje teraz wiadomości. |  |
| T1468 | komunikat błędu | Nie znaleziono lekcji. |  |
| T1469 | komunikat błędu | Nie można teraz otworzyć rozmowy. |  |
| T1470 | komunikat błędu | Wiadomość jest pusta. |  |
| T1471 | komunikat błędu | Wiadomość jest za długa. |  |
| T1472 | komunikat błędu | Nie znaleziono rozmowy. |  |
| T1473 | komunikat błędu | Nie udało się wysłać wiadomości. |  |
| T1474 | komunikat błędu | Nie można zgłosić tej wiadomości. |  |

### `src/lib/contact-info.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1475 | etykieta | Usuń adres e-mail. Z uczniami rozmawiasz przez czat w aplikacji. |  |
| T1476 | etykieta | Usuń linki. Mogą prowadzić do danych kontaktowych. |  |
| T1477 | etykieta | Usuń nazwy komunikatorów (WhatsApp, Messenger, Instagram i podobne). |  |
| T1478 | etykieta | Usuń numer telefonu. Kontakt udostępniamy po pierwszej opłaconej lekcji. |  |
| T1479 | napis | [kontakt ukryty do pierwszej lekcji] |  |

### `src/lib/ical.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1480 | napis | PRODID:-//{BRAND_NAME}//Kalendarz lekcji//PL |  |
| T1481 | napis | STATUS:{e.cancelled ? "CANCELLED" : "CONFIRMED"} |  |

### `src/lib/lesson-status.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1482 | etykieta | czeka na płatność |  |
| T1483 | etykieta | do opłacenia |  |
| T1484 | etykieta | potwierdzona |  |
| T1485 | etykieta | odbyta |  |
| T1486 | etykieta | odbyta |  |
| T1487 | etykieta | zgłoszony problem |  |
| T1488 | etykieta | odwołana |  |
| T1489 | etykieta | zwrócona |  |
| T1490 | etykieta | nieopłacona |  |

### `src/lib/levels.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1491 | etykieta | Klasy 1–3 |  |
| T1492 | etykieta | Klasy 4–8 |  |
| T1493 | etykieta | Egzamin ósmoklasisty |  |
| T1494 | etykieta | Liceum / technikum |  |
| T1495 | etykieta | Matura podstawowa |  |
| T1496 | etykieta | Matura rozszerzona |  |
| T1497 | etykieta | Studia |  |
| T1498 | etykieta | Dorośli |  |

### `src/lib/money/split.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1499 | napis | priceGrosze must be a non-negative integer, got {priceGrosze} |  |

### `src/lib/onboarding.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1563 | etykieta | Dane |  |
| T1564 | etykieta | Imię, zdjęcie, miasto |  |
| T1565 | etykieta | Przedmioty i ceny |  |
| T1566 | etykieta | Czego uczysz i za ile |  |
| T1567 | etykieta | O mnie |  |
| T1568 | etykieta | Bio, wykształcenie, wideo |  |
| T1569 | etykieta | Dostępność |  |
| T1570 | etykieta | Tygodniowy grafik |  |
| T1571 | etykieta | Publikacja |  |
| T1572 | etykieta | Zasady i wypłaty |  |
| T1573 | napis | Podaj imię i nazwisko (krok 1). |  |
| T1574 | napis | Wybierz miasto (krok 1). |  |
| T1575 | napis | Dodaj co najmniej jeden przedmiot z ceną (krok 2). |  |
| T1576 | napis | Podaj adres lekcji u siebie (krok 2). |  |
| T1577 | napis | Podaj promień dojazdu do ucznia (krok 2). |  |
| T1578 | napis | Napisz bio (min. {BIO_MIN_LENGTH} znaków, krok 3). |  |
| T1579 | napis | Dodaj co najmniej jeden przedział dostępności (krok 4). |  |

### `src/lib/roles.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1580 | etykieta | Rodzic |  |
| T1581 | etykieta | Uczeń (18+) |  |
| T1582 | etykieta | Uczeń |  |
| T1583 | etykieta | Korepetytor |  |
| T1584 | etykieta | Administrator |  |

### `src/lib/search-params.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1585 | etykieta | Online |  |
| T1586 | etykieta | U korepetytora |  |
| T1587 | etykieta | U ucznia |  |
| T1588 | etykieta | Poniedziałek |  |
| T1589 | etykieta | Wtorek |  |
| T1590 | etykieta | Środa |  |
| T1591 | etykieta | Czwartek |  |
| T1592 | etykieta | Piątek |  |
| T1593 | etykieta | Sobota |  |
| T1594 | etykieta | Niedziela |  |
| T1595 | etykieta | Rano (6–12) |  |
| T1596 | etykieta | Po południu (12–17) |  |
| T1597 | etykieta | Wieczorem (17–22) |  |
| T1598 | etykieta | Trafność |  |
| T1599 | etykieta | Cena: od najniższej |  |
| T1600 | etykieta | Ocena |  |
| T1601 | etykieta | Odległość |  |

### `src/lib/stripe/connect.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1602 | etykieta | Korepetycje |  |

### `src/lib/stripe/server.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1603 | etykieta | korki-prototyp |  |

### `src/lib/stripe/subscriptions.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1604 | etykieta | {BRAND_NAME} Pro |  |
| T1605 | etykieta | Abonament {BRAND_NAME} Pro |  |

### `src/lib/time.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1606 | napis | Europe/Warsaw |  |

### `src/lib/trial.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1607 | napis | Pierwsza lekcja próbna gratis |  |
| T1608 | napis | od {formatPLN(price)} |  |
| T1609 | napis | Lekcja próbna: {from} (bez zniżki) |  |
| T1610 | napis | Lekcja próbna za pół ceny: {from} |  |
| T1611 | napis | Lekcja próbna −{100 - pct}%: {from} |  |

### `src/lib/tutor-finance.ts`

| ID | rodzaj | tekst | kontekst |
| --- | --- | --- | --- |
| T1612 | napis | Data lekcji |  |
| T1613 | napis | Uczeń |  |
| T1614 | napis | Przedmiot |  |
| T1615 | napis | Status |  |
| T1616 | napis | Cena brutto (zł) |  |
| T1617 | napis | Opłata platformy (zł) |  |
| T1618 | napis | Netto dla Ciebie (zł) |  |
| T1619 | napis | Data wypłaty |  |
| T1620 | napis | Wypłacono (zł) |  |
