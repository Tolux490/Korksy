# Reklama Korksy: gdzie jesteśmy (dla nowej sesji)

## v2 (12.12): wersja reklamowa pod FB/IG/TikTok: NAJNOWSZA

Powód: v1 wyglądała jak prezentacja, nie reklama. Wzór: reklama Tutova (tutova-claude-code/video/reklama/tutova-reklama.mp4,
spokojny lektor, nagranie ekranu 16:9, 1:17); v2 idzie dalej w stronę reklamy z Reelsów.
- Kompozycja `korksy-v2` (src/v2/Ad2.tsx, czasy w src/v2/words.ts), 21,8 s, render: `npx remotion render korksy-v2 out/korksy-reklama-v2-oscar.mp4 --port 3210`.
  v1 (`korksy-9x16`) zostaje bez zmian.
- Lektor (od 12.12 wieczorem): Oscar – Energetic & Direct (04BD7Fenyf9Ysq983wrd), eleven_v4, out/v2/lektor-oscar.mp3 (23,7 s)
  przyspieszony ×1,12 (ffmpeg atempo, bez zmiany wysokości) i znormalizowany → public/v2/lektor-oscar.mp3 (21,1 s, −16 LUFS).
  Przełącznik głosu: `VOICE` w src/v2/words.ts („oscar” / „nikola”); cięcia (CUT) i akcenty (BEAT: pieczątka, plakietka,
  powiadomienie, logo, przycisk) liczą się z czasów słów, więc po przełączeniu nic więcej nie trzeba ruszać.
  Poprzedni głos: Nikola – Entuzjastyczna i rzeczowa (ykDBnRZutaXI5uM62p9r), public/v2/lektor.mp3.
  Tekst: „Dzwonisz do pięciu korepetytorów… i nikt nie ma wolnego terminu? / Na Korksy od razu widzisz, kto ma wolny termin
  w tym tygodniu. / Wybierasz godzinę i rezerwujesz lekcję w minutę. / Opinie są tylko od osób po prawdziwej lekcji. /
  Z korepetytorem piszesz na czacie, a o lekcji przypomnimy Ci sami. / Korksy. Wejdź i znajdź korepetytora jeszcze dziś.”
  Czasy słów z transkrypcji ElevenLabs Scribe z timestampami (flow bFgZK4iauYWRRK1iVZPv: Nikola węzeł SnHvTpoQSU2z4iqwb5xn,
  Oscar węzeł ok00K1y7YtGDmvTXPzjn); w words.ts są czasy z ORYGINALNEGO nagrania, przyspieszenie przelicza kod.
- Muzyka: out/v2/muzyka-a.mp3 → public/v2/muzyka.mp3 (eleven_music_v2_5, narastanie i drop ok. 4,0 s, mocny koniec ok. 20,3 s).
  Startuje 0,3 s po początku, więc drop wypada na „Na Korksy”. Przyciszana pod mową. Wariant b w out/v2/muzyka-b.mp3.
  Nie sprawdzone uchem, czy nie ma wokalu (w ustawieniach „Instrumental: Off”, w opisie: bez wokalu).
- Efekty: public/sfx (whoosh na cięciach, pop, pieczątka, kliknięcia, dzwonek powiadomienia), eleven_text_to_sound_v3.
- Obraz: hak na ciemnym tle (5 nieodebranych połączeń + pieczątka BRAK TERMINÓW), potem nagrania na cały ekran z
  najazdami kamery, naklejka z hasłem sceny u góry, napisy słowo po słowie (aktywne limonkowe), plansza z przyciskiem
  „Znajdź korepetytora” i adresem `cta` (domyślnie korksy.pl: zmienić/wyłączyć, dopóki domena nie jest kupiona).
- UWAGA: arkusze out/sheets/*.jpg są przesunięte o ok. +0,6 s względem prawdziwych czasów w plikach (ffmpeg -r).
  Odcinki w v2 dobrane z dokładnych klatek (ffmpeg -ss), np. ładowanie wyników m-szukaj = 3,9–4,7 s.
- Wynik (Oscar): out/korksy-reklama-v2-oscar.mp4 (1080×1920, 21,8 s, −15,9 LUFS, szczyt −1,7 dBTP). Nie przesłuchane.
  Wersja z Nikolą: out/korksy-reklama-v2.mp4 (21,7 s), podgląd klatek out/korksy-reklama-v2-klatki.jpg.

## v1 (poniżej: stan sprzed v2)

Cel: reklama 9:16, ok. 25 s, złożona w Remotion z prawdziwych nagrań strony; ElevenLabs tylko do głosu lektora.

Gotowe:
- `SCENARIUSZ.md`: 7 scen (czas, lektor, obraz, napis), zasady.
- `LEKTOR.txt`: tekst lektora, linia = scena.
- `scripts/record.mjs`: nagrywa ujęcia z http://localhost:3000 (serwer korki: `npm run dev` w Desktop/korki)
  do `public/footage/*.webm`. Nagrane 12.12 w pełnej rozdzielczości: telefon 1170×2532, komputer 2160×1350
  (wymaga `--force-device-scale-factor`, sam deviceScaleFactor kontekstu dawał 390×844). Stare 1× w `out/footage-1x/`.
- `scripts/grid.mjs <id>`: arkusz klatek ujęcia co 0,5 s z czasem → `out/sheets/<id>.jpg` (do dobierania odcinków).
- `scripts/stills.mjs <klatki…>`: wybrane klatki reklamy → `out/stills/` + arkusz.
- `scripts/pack.mjs`, `scripts/set-photos.mjs`, `dla-elevenlabs/PORTRETY.txt`: jak wcześniej (portrety AI jeszcze nie przyszły, `zdjecia/` puste).
- **Reklama złożona** (`src/`): Root.tsx (calculateMetadata czyta długości `public/vo/0N.mp3`), Ad.tsx, scenes.tsx, ui.tsx
  (ramki telefonu i laptopa, napisy Funnel Display z limonkowym zakreślaczem, Clip = odcinek nagrania dopasowany do sceny).
  Odcinki nagrań: w `scenes.tsx` (from/to w sekundach). Adres na końcu: `cta` w `src/Root.tsx` (teraz `korksy.pl`).
- **Głos gotowy**: connector „Elevenlabs MCP” w Claude (klucz w .env niepotrzebny), głos wybrany przez użytkownika
  `Lyzn1HYNQ1Hd1e402hvP`, model eleven_multilingual_v2, flow „Korksy reklama – lektor” (bFgZK4iauYWRRK1iVZPv) na koncie.
  Użytkownik chce **cały tekst jednym nagraniem** (linia po linii brzmiało niespójnie): `out/lektor-calosc/a.mp3`
  (21,8 s, użyte) i `b.mp3` (24,8 s, wolniejsze, zapas). `node scripts/split-vo.mjs out/lektor-calosc/a.mp3 12
  --cuts=2.56,4.935,7.855,12.575,14.91,18.99` tnie je w pauzach na `public/vo/01–07.mp3` (+12 dB). Automat bez --cuts
  pomylił pauzę po „Korksy.” z granicą akapitu, dlatego cięcia podane ręcznie. LEAD = PAD = 0: głos płynie jak nagrany.
  Dawne osobne linie: `out/vo-osobno/`. Próbki innych głosów (Magdalena, Julia, Marek, Rafał): `out/probki/`.
- **Muzyka**: eleven_music_v2_5, 25 s, warianty `out/muzyka/a.mp3` (użyty → `public/muzyka.mp3`) i `b.mp3`.
  Ad.tsx przycisza ją pod głosem (0,16) i daje 0,55 w przerwach, wycisza w ostatnich 24 klatkach. Brak pliku = bez muzyki.
- **Render: `out/korksy-reklama-9x16.mp4`** (23,1 s, 1080×1920, H.264 + AAC, −18,5 LUFS, szczyt −2 dBTP).
- `scripts/voice.mjs`: zapasowa droga przez API z kluczem (nieużyta, nieprzetestowana).

Następne kroki:
1. Użytkownik ogląda `out/korksy-reklama-9x16.mp4` i zgłasza poprawki (tempo, proporcja muzyki do głosu,
   czy w muzyce nie ma wokalu: ustawienie generacji pokazywało „Instrumental: Off”, choć prompt mówił „no vocals”).
   Zmiana tekstu = nowe całe nagranie jednym wywołaniem, potem split-vo.mjs (sprawdzić pauzy) i `npm run render`.
2. Gdy przyjdą portrety: `node scripts/set-photos.mjs`, potem `node scripts/record.mjs` (zmienią się wtedy momenty
   w nagraniach: sprawdzić `scripts/grid.mjs` i odcinki w `scenes.tsx`), `node scripts/pack.mjs`.

Uwagi: porty Remotion 3200/3210 (3000 zajmuje korki). Adres `korksy.pl` pokazywać dopiero po kupnie domeny;
nie obiecywać płatności online/BLIK (beta: płatność u korepetytora). Sceny 1 i 6 (lista połączeń, powiadomienie)
to grafika, nie nagranie.

## Praca na innym komputerze / w chmurze

- Reklama jest folderem `reklama/` w repozytorium aplikacji (GitHub Tolux490/Korksy). `cd reklama && npm install`.
  (Na PC właściciela oryginał leży w Desktop/korksy-reklama, a node_modules to dowiązanie do Desktop/YT/shorts: tam nie instalować.)
- Render: `npx remotion render korksy-v2 out/korksy-reklama-v2-oscar.mp4`. Gotowe reklamy, lektor i muzyka są w `out/` w repo.
- Skrypty `scripts/record.mjs`, `set-photos.mjs`, `pack.mjs` zakładają, że obok leży repo aplikacji (`Desktop/korki`
  z `.env.local` i uruchomionym `npm run dev`) oraz Playwright z projektu Tutova: na innym komputerze trzeba poprawić
  ścieżki na górze skryptów.
- Głos/muzyka: connector „Elevenlabs MCP” w Claude (konto właściciela), nie klucz w `.env`.
- Koncepcje logo: `logo-koncepcje/` (otwierać przez `node logo-koncepcje/serve.mjs`, port 4321).
- Aplikacja: katalog nadrzędny (ustalenia w `../docs/PRZEKAZANIE.md`); skrypty mogą wskazywać `..` zamiast Desktop/korki.
