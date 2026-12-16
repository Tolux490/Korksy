# Korksy: stan projektu i ustalenia (przekazanie, 15.12.2026)

Ten plik zastępuje notatki, które Claude trzymał lokalnie na komputerze właściciela. Sesja w chmurze albo na innym
komputerze powinna go przeczytać przed pracą i dopisywać tu nowe ustalenia (zamiast w lokalnej pamięci).

## Produkt i decyzje

- **Nazwa: Korksy** (wybrana 05.12.2026). Domena **korksy.pl jeszcze niekupiona**: nie zmieniać konfiguracji domeny
  ani adresów w kodzie, dopóki właściciel jej nie kupi. Strona działa na https://korki-six.vercel.app.
  Nazwa w kodzie: `src/lib/brand.ts` i `mobile/src/lib/brand.ts` (`BRAND_NAME`).
- **Logo: „Kalendarz z k.” (koncepcja HI)**: zielona kartka kalendarza z białym k, limonkowa kropka w prawym dolnym rogu,
  dwa uchwyty u góry z limonkowym wnętrzem; napis „korksy.” z limonkową kropką. Na ciemnym tle kartka biała.
  Kod: `src/components/brand-mark.tsx`, `logo.tsx`, `brand-icon.tsx`; ikony aplikacji w `mobile/assets/images/`.
  Zapasowe koncepcje (właściciel prosił, żeby je pamiętać): D dymek z k, E zakreślacz, DE dymek-zakreślacz,
  H kartka bez kropki, I „k.” z kropką, korek-maskotka (tylko maskotka, nie logo). Odrzucone: korek absolwent,
  ołówek, iskra, kalendarz z kropek w kształcie K.
- **Kolory**: zieleń #006D48, ciemna zieleń #043726, tusz #0B1F17, kość słoniowa #FBFAF6, limonka #D9EF7C
  (na jasnym tle kropka #9BC23A). Fonty: Funnel Display (nagłówki), Funnel Sans (tekst).
- **Start jako test bez firmy (od 05.12.2026)**: `settings.online_payments = false` i `search_requires_payouts = false`:
  pojedyncze lekcje, rodzic płaci korepetytorowi bezpośrednio, bez prowizji (`bookings.pay_direct`,
  `create_direct_booking`, migracja `20260928003000_direct_payment.sql`). Cel: 10–20 korepetytorów z jednej okolicy,
  mierzyć lekcje tygodniowo i powroty rodziców. Dopiero przy ok. 30+ lekcjach/mies.: JDG, Stripe live z prowizją,
  prawnik, potem sklepy (Android przed iPhone'em). Nie namawiać teraz do firmy ani publikacji w sklepach.
- **Konto podglądu dziecka** (student_minor, kod od rodzica, tylko podgląd): zaplanowane, świadomie odłożone.
  Nie budować bez prośby; przypomnieć, gdy wraca temat dzieci.
- Widok `public_tutors` jest celowo `security definer` (doradca Supabase zgłasza CRITICAL): ogranicza wiersze do
  aktywnych korepetytorów i kolumny do publicznych, współrzędne zaokrąglone do ok. 1 km. Nie przełączać na
  security_invoker (odsłoniłoby dokładne lat/lng).

## Zasady pracy (od właściciela)

- Odpowiadać po polsku. W tekstach na stronie bez długich myślników (—).
- Zmiany wyglądu strony/logo: najpierw pokazać propozycje do zatwierdzenia, dopiero potem zmieniać stronę.
- Hasła i klucze tylko w `.env.local` (nie w repozytorium, nie w czacie). Nie wpisywać haseł w formularze logowania;
  sesje testowe tylko przez `admin.auth.admin.generateLink` (magic link) dla kont `@korkuj.test`.
- Stripe tylko w trybie testowym.
- Wdrożenie produkcyjne (`npx vercel deploy --prod`) i `supabase db push` robi właściciel sam.
- Baza Supabase jest wspólna i produkcyjna: skrypty testowe nie mogą tworzyć rezerwacji ani wysyłać wiadomości
  prawdziwym użytkownikom; nie zmieniać haseł prawdziwych kont (@wp.pl itp.) bez zgody.
- Commit/push tylko na prośbę właściciela.

## Do zrobienia

Właściciel:
- `npx.cmd vercel login`, potem `npx.cmd vercel deploy --prod` (na produkcji jest jeszcze stare logo „korki”).
- W Supabase → Authentication → URL Configuration dodać Redirect URL `korksy://**` (nowy schemat aplikacji).
- Kupić korksy.pl przed publikacją reklamy (reklama kończy się adresem korksy.pl).
- Zdjęcia testowych korepetytorów: decyzja z 15.12 to darmowe zdjęcia z Unsplash, nie portrety AI. Są w `scripts/demo-photos/` (21 osób). Wgrać na bazę poleceniem `npx tsx scripts/demo-photos.mts` (potrzebny `.env.local`).

Przed prawdziwym startem:
- Ukryć testowych korepetytorów (`@korkuj.test`, 22 profile) na stronie, bo prawdziwi rodzice mogliby ich rezerwować. Zdjęcia z Unsplash przedstawiają prawdziwych ludzi, więc zdjąć je razem z kontami (`npx tsx scripts/demo-photos.mts --usun`).

## Powiązane projekty

- **Reklama** (Remotion, ElevenLabs): folder `reklama/` w tym repozytorium, stan w `reklama/STATUS.md`.
  Ma własne `package.json` (`cd reklama && npm install`); wyłączona z typecheck, lint i wdrożeń Vercel.
- Koncepcje logo (HTML/PNG): `reklama/logo-koncepcje/`.

## Praca zdalnie / w chmurze

- Zmienne środowiskowe: lista nazw w `.env.example` (web) i `mobile/.env.example`. Wartości są w Vercel
  (`npx vercel env pull .env.local` po `vercel login` i `vercel link`) albo trzeba je wpisać w ustawieniach
  środowiska sesji w chmurze. Bez `SUPABASE_SERVICE_ROLE_KEY` nie działają skrypty administracyjne.
- `npm install`, potem `npm run dev` (port 3000). Testy: `npm run typecheck && npm run lint && npm test`.
- Ustalenie z 15.12: wszystko idzie przez chmurę. Właściciel nie uruchamia plików ani poleceń, tylko pisze w czacie.
  Claude pracuje w środowisku „Korksy” (instaluje paczki strony, reklamy i aplikacji na starcie) i wysyła zmiany na GitHuba.
  Vercel połączony z repozytorium Tolux490/Korksy: gałąź robocza daje link podglądu (do pokazywania koledze),
  `master` = produkcja. Decyzja właściciela z 15.12: zmiany mają od razu trafiać na stronę, więc po każdej
  sprawdzonej zmianie (typecheck, lint, testy) gałąź robocza idzie też do `master` (fast-forward). Komputer w Holandii (Desktop\korki) po powrocie
  aktualizuje się przez `git pull` z GitHuba; robi to Claude na tym komputerze.
- Dostępy w środowisku „Korksy” (od 15.12): token Vercel (api.vercel.com) i klucz Secret Supabase (nagłówek `apikey`)
  zapisane jako sekrety sieciowe; proxy je wstawia, wartości nie ma w plikach. W `.env.local` w chmurze:
  `SUPABASE_SERVICE_ROLE_KEY=sb_secret_proxyinjected` (atrapa), resztę daje `vercel env pull` z tokenem-atrapą.
  Skrypty Node uruchamiać z `NODE_USE_ENV_PROXY=1` (inaczej fetch nie przechodzi przez proxy).
  Projekt Vercel „korki” jest połączony z GitHubem (Tolux490/Korksy), produkcja = `master`.

## Propozycja nowego cennika (16.12, NIEZATWIERDZONA, nic nie wdrażać)

Od kolegi (doradca). Właściciel: „zapamiętaj, na razie nic nie zmieniaj”. Obowiązuje nadal SPEC (Free/Pro), a w fazie testów płatność bezpośrednio u korepetytora.
- Uczeń z Korksy: rodzic płaci +5 zł „ochrony” za lekcję; korepetytor 5% (founding: 0% na start).
- Własny uczeń: 0 zł od rodzica, 0% prowizji, koszt Stripe przerzucony na korepetytora, plus „Korksy Tools” wg liczby aktywnych własnych uczniów:
  1–5: 0 zł, 6–10: 29 zł/mies., każdy powyżej 10: +2 zł, maks. 79 zł; pierwsze 3 miesiące 0 zł (z widoczną przyszłą opłatą).
- Bez Pro, bez płatnego podbicia w wynikach.
Uwagi Claude: skok 0→29 zł przy 6. uczniu (lepiej płynnie, np. 5 zł za ucznia powyżej 5); zdefiniować „aktywnego ucznia”
(min. 1 lekcja w miesiącu); prognoza 35 zł średnio zawyżona (wielu będzie na 0 zł); +5 zł dla rodzica musi dawać widoczną ochronę.
Porównanie z obecnym modelem: nowy tańszy dla korepetytorów we wszystkich scenariuszach, platforma zarabia mniej na
korepetytorach z samymi własnymi uczniami, więcej na mieszanych; ryzyko omijania mniejsze. Wdrażać dopiero przy przejściu na płatne.
