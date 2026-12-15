# Korksy: reklama 30 s (9:16)

Format: pionowy 1080 × 1920, 30 kl./s, ok. 30 sekund. TikTok, Instagram Reels, YouTube Shorts, Facebook.
Dla kogo: rodzice uczniów szkół podstawowych i liceów (to oni szukają i płacą), drugi odbiorca: licealiści.
Cel: wejście na stronę i wyszukanie korepetytora.

Zasady:
- pierwsza sekunda: problem, który każdy rodzic zna, bez logo;
- napisy na ekranie niosą sens, bo większość ogląda bez dźwięku;
- tekst poza dolnymi 20% i prawymi 15% kadru (tam są przyciski aplikacji);
- tylko prawdziwe funkcje, bez liczb, których nie mamy (żadnych „1000 korepetytorów”);
- w becie płaci się korepetytorowi bezpośrednio, więc reklama nie obiecuje płatności online ani BLIK.

| # | Czas | Lektor (ElevenLabs) | Na ekranie | Napis |
|---|---|---|---|---|
| 1 | 0–3 s | Pięć telefonów. Zero wolnych terminów. | Grafika: lista połączeń do korepetytorów, przy każdym „Nie odbiera”, „Brak miejsc”, „Odezwę się”. | 5 telefonów. 0 terminów. |
| 2 | 3–8 s | Na Korksy wpisujesz przedmiot i miasto… | Nagranie z telefonu: strona główna, wpisywanie „matematyka”, wybór miasta, Szukaj. | Wpisz przedmiot i miasto |
| 3 | 8–12 s | …i od razu widzisz, kto ma wolny termin w tym tygodniu. | Telefon: lista korepetytorów, przewijanie, zielone „Wolny termin”. | Wolne terminy od razu |
| 4 | 12–17 s | Opinie są tylko od osób po lekcji. Wybierasz godzinę i gotowe. | Telefon: profil korepetytorki, przewinięcie do terminów, stuknięcie w godzinę, ekran rezerwacji. | Opinie tylko po lekcji |
| 5 | 17–22 s | Działa na telefonie i na komputerze. | Komputer i telefon obok siebie: wyszukiwarka z filtrem terminu na laptopie, profil na telefonie. | Telefon i komputer |
| 6 | 22–27 s | Z korepetytorem piszesz na czacie, a o lekcji przypomnimy Ci sami. | Telefon: czat z korepetytorką, potem powiadomienie „Jutro 17:00: matematyka”. | Czat i przypomnienia |
| 7 | 27–30 s | Korksy. Korepetytor z wolnym terminem. | Plansza: logo, hasło, adres strony. | korksy.pl |

Słów: ok. 70, czyli ok. 28–30 s mówione spokojnie.

## Głos (ElevenLabs)

Tekst do wklejenia jest w `LEKTOR.txt`, każda scena w osobnej linii.
Najprościej: wygeneruj każdą linię osobno i zapisz jako `public/vo/01.mp3` … `public/vo/07.mp3`.
Film sam dopasuje długość każdej sceny do nagrania.

Ustawienia, od których warto zacząć:
- model: Multilingual v2 (najlepiej brzmi po polsku) albo v3, jeśli masz;
- głos: ciepły, spokojny, w wieku rodzica (30–45 lat), nie „radiowy”;
- Stability ok. 45%, Similarity ok. 75%, Style 0–15%, Speed 1.0;
- linia 1 krócej i z pauzą po kropce; linia 7 wolniej, z pauzą po „Korksy”.

## Uwaga przed publikacją

Adres na końcu to `korksy.pl`. Pokazuj reklamę dopiero, gdy domena jest kupiona i strona pod nią działa.
Do tego czasu adres zmienisz jednym ustawieniem (`cta` w `src/Root.tsx`).
