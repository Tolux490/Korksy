# Korkuj

Prototyp aplikacji do rezerwacji i opłacania korepetycji („Booksy dla korepetytorów”).
Pełna specyfikacja: [SPEC.md](SPEC.md). Stan: **etap M8 — wszystkie etapy prototypu gotowe** — M1 fundament, M2 profile i wyszukiwarka, M3 kalendarz, M4 płatności Stripe, M5 po lekcji, M6 pakiety, serie i Pro, M7 czat, notatki, opinie, e-maile i ranking, M8 panel admina (użytkownicy, weryfikacja, lekcje, spory, płatności, moderacja, ustawienia, statystyki), uczniowie i zaproszenia, finanse z CSV, płatności rodzica, harmonogram zadań i wdrożenie na Vercel.

Stack: Next.js 16 (App Router) · TypeScript · Tailwind 4 · shadcn/ui · Supabase (Postgres, Auth, RLS) · Vitest + PGlite.

## Uruchomienie lokalne

Wymagany Node.js 20.9+. Potrzebujesz bazy Supabase — wybierz **A** (bez instalowania czegokolwiek) albo **B** (lokalnie, wymaga Dockera).

```bash
npm install
cp .env.example .env.local
```

### A. Supabase w chmurze (darmowy plan)

1. Załóż projekt na [supabase.com](https://supabase.com/dashboard) — region **Central EU (Frankfurt)**.
2. Połącz repo z projektem i wgraj migracje:
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-projektu>
   npm run db:push
   ```
3. W `.env.local` wpisz URL i klucze z **Project Settings → API Keys** (publishable + secret).
4. **Authentication → URL Configuration**: Site URL `http://localhost:3000`, Redirect URLs `http://localhost:3000/auth/callback`.
5. (Opcjonalnie, wygodniej przy testach) **Authentication → Sign In / Providers → Email**: wyłącz „Confirm email”.

### B. Supabase lokalnie (Docker Desktop)

```bash
npm run db:start      # pierwsze uruchomienie pobiera obrazy (kilka minut)
npm run db:reset      # migracje od zera
npx supabase status   # URL i klucze do .env.local
```

### Dane testowe i start

```bash
npm run db:seed   # 20 korepetytorów w Warszawie, 5 rodziców z dziećmi, admin
npm run dev       # http://localhost:3000
```

Konta testowe (hasło: `SEED_USER_PASSWORD` z `.env.local`):

| Rola | E-mail |
| --- | --- |
| Admin | `admin@korkuj.test` |
| Korepetytor | `korepetytor1@korkuj.test` … `korepetytor20@korkuj.test` |
| Rodzic | `rodzic1@korkuj.test` … `rodzic5@korkuj.test` |
| Uczeń dorosły | `uczen1@korkuj.test` |
| Konto podglądu dziecka | `dziecko1@korkuj.test` |
| Korepetytor w szkicu (do przejścia kreatora) | `nowy-korepetytor@korkuj.test` |

Logowanie Google wymaga skonfigurowania dostawcy Google w Supabase (Authentication → Providers).

## Skrypty

| Polecenie | Co robi |
| --- | --- |
| `npm run dev` | serwer deweloperski |
| `npm test` | testy (Vitest); testy bazy działają na PGlite, bez Dockera i bez Supabase |
| `npm run typecheck` / `npm run lint` | TypeScript / ESLint |
| `npm run db:push` | wgrywa nowe migracje do podlinkowanego projektu |
| `npm run db:reset` | lokalna baza od zera (Docker) |
| `npm run db:seed` | dane testowe (usuwa i tworzy od nowa konta `@korkuj.test`) |
| `npm run db:types` | generuje typy TS ze schematu (po `supabase link`) — po każdej nowej migracji |
| `npx tsx scripts/smoke-m2.mts` | test dymny M2 na prawdziwym Supabase (kreator → publikacja → wyszukiwarka) |
| `npx tsx scripts/smoke-m3.mts` | test dymny M3: 10 równoległych rezerwacji tego samego terminu → dokładnie 1 udana |
| `npx tsx scripts/smoke-m6.mts` | test dymny M6: pakiet → lekcje z pakietu → zwrot po wygaśnięciu; seria z obciążeniem zapisanej karty; sesja Pro |
| `npx tsx scripts/smoke-m7.mts` | test dymny M7: numer telefonu w czacie ukryty przed 1. opłaconą lekcją i widoczny po niej; notatka → e-mail; opinia → średnia |
| `npx tsx scripts/smoke-m5.mts` | test dymny M5: płatność testową kartą → odwołanie ze zwrotem, późne odwołanie, spór, kolejka wypłat |
| `npx tsx scripts/smoke-m8.mts` | test dymny M8: dokument w prywatnym buckecie → znaczek, zawieszenie blokuje logowanie, link resetu hasła, ręczna zmiana statusu z logiem, zaproszenie → uczeń własny |
| `npx tsx scripts/smoke-wallet.mts` | test cennika i salda: odwołanie na saldo, lekcja opłacona saldem, wypłata salda na kartę (prawdziwy zwrot w Stripe testowym) |
| `npx tsx scripts/smoke-privacy.mts [adres]` | test kalendarza rodzica (iCal), limitów prób, załączników w czacie (prywatny bucket, podpisane linki), przeszkód do usunięcia konta i cronów `daily-cleanup` / `sync-calendars` |
| `npx tsx scripts/schedule-cron.mts <adres>` | po wdrożeniu: pg_cron zaczyna wołać `/api/cron/*` na produkcji (adres i sekret w Supabase Vault) |
| `npx tsx scripts/smoke-m4.mts` | test dymny M4: rezerwacja → płatność → potwierdzenie, spóźniona płatność; Stripe, gdy jest klucz testowy |

## Struktura

```
supabase/migrations/   schemat, funkcje (transition_lesson), RLS, dane referencyjne
tests/db/              testy migracji, cyklu życia lekcji i RLS na PGlite
scripts/seed.ts        dane testowe przez Auth Admin API
src/proxy.ts           odświeżanie sesji, ochrona ścieżek (w Next 16 „proxy” zamiast „middleware”)
src/lib/supabase/      klienci: przeglądarka, serwer (RLS), admin (service role, tylko serwer)
src/lib/money/split.ts computeSplit — podział kwoty lekcji
src/lib/slots.ts       algorytm wolnych terminów (czas polski ↔ UTC w src/lib/warsaw-time.ts)
src/app/(auth)/        logowanie (hasło, magic link, Google), rejestracja z wyborem roli
src/app/panel|tutor|admin/  sekcje ról
src/app/onboarding/tutor/   kreator korepetytora (5 kroków)
src/app/szukaj, korepetytor/[slug], korepetycje/…  wyszukiwarka, profil publiczny, strony SEO
```

## E-maile (M7)

Powiadomienia trafiają do tabeli `notifications` (triggery + pg_cron co 10 min), a wysyła je `POST /api/cron/send-notifications` (nagłówek `Authorization: Bearer CRON_SECRET`) albo przycisk „Uruchom zadania teraz” w panelu admina (Przegląd). Bez `RESEND_API_KEY` e-maile są tylko wypisywane w konsoli serwera (`[e-mail/log] …`), nic nie wychodzi na zewnątrz. Żeby wysyłać naprawdę: konto na resend.com, klucz w `.env.local` jako `RESEND_API_KEY`, a `EMAIL_FROM` z domeny zweryfikowanej w Resend.

## Kalendarze, prywatność, bezpieczeństwo

- **Kalendarz w obie strony.** Korepetytor podpina prywatny link iCal (Google, Apple, Outlook) w /tutor/kalendarz; co 15 minut (`korki-app-sync-calendars`) pobieramy same godziny zajętości i chowamy je z wolnych terminów. W drugą stronę: prywatny link iCal z lekcjami (korepetytor w /tutor/kalendarz, rodzic z lekcjami wszystkich dzieci w /panel) z przyciskami „Dodaj do Google Calendar” / „Apple”.
- **Limity prób** (`src/lib/rate-limit.ts`, licznik w `public.rate_limits`): logowanie, link logowania, rejestracja, wiadomości, pliki, rezerwacje, zgłoszenia, eksport danych.
- **Załączniki w czacie:** prywatny bucket `chat-attachments` (10 MB, PDF / zdjęcia / DOCX / TXT), dopiero po pierwszej opłaconej lekcji pary. Wgrywanie przez jednorazowy podpisany link, pobieranie przez `/api/zalaczniki/…` po sprawdzeniu RLS.
- **RODO:** „Pobierz moje dane” (`/api/konto/eksport`, JSON) i „Usuń konto” w /konto. Usunięcie blokuje logowanie od razu; po `account_deletion_grace_days` (30) cron `korki-app-daily-cleanup` anonimizuje dane i kasuje pliki. Lekcje i płatności zostają bez danych osobowych. Admin może przywrócić konto w okresie karencji.
- **Regulamin i polityka prywatności:** `/regulamin`, `/polityka-prywatnosci`, wersje robocze. Dane firmy w `src/lib/legal.ts`; po sprawdzeniu przez prawnika ustaw `DRAFT: false`.

## Wdrożenie (Vercel, tryb testowy Stripe)

Baza zostaje ta sama (Supabase w chmurze), Stripe dalej w trybie testowym. Region funkcji: Dublin (`vercel.json`), obok bazy w Irlandii.

1. **Projekt w Vercelu.** Najprościej z tego folderu, bez GitHuba (w PowerShellu `npx.cmd`):
   `npx vercel login`, potem `npx vercel` (pierwsze wdrożenie tworzy projekt; pytania zostaw domyślne).
   Albo: repozytorium na GitHubie → vercel.com → Add New → Project → Import.
2. **Zmienne środowiskowe** (Vercel → Project → Settings → Environment Variables, środowisko Production) — te same co w `.env.local`, z wyjątkami:
   - `NEXT_PUBLIC_APP_URL` = adres produkcyjny, np. `https://korki.vercel.app`,
   - `SEED_USER_PASSWORD` — **nie dodawaj** (seed uruchamiasz tylko lokalnie),
   - `STRIPE_WEBHOOK_SECRET` — z kroku 4.
   Po zmianie zmiennych: `npx vercel --prod` (albo Redeploy w panelu).
3. **Supabase → Authentication → URL Configuration:** Site URL = adres produkcyjny; Redirect URLs: dodaj `https://…/auth/callback` i `https://…/auth/confirm` (zostaw też `http://localhost:3000/**` do pracy lokalnej).
4. **Webhook Stripe** (Dashboard w trybie testowym → Developers → Webhooks → Add endpoint): URL `https://…/api/stripe/webhook`, zdarzenia: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `customer.subscription.created|updated|deleted`, `charge.dispute.created`; drugi endpoint na ten sam URL z zaznaczonym „Connected accounts” dla `account.updated`. Signing secret (`whsec_…`) → `STRIPE_WEBHOOK_SECRET` w Vercelu → redeploy. (Status konta Stripe korepetytora odświeża się też przy wejściu na `/tutor/wyplaty`.)
5. **Harmonogram zadań** (wypłaty, obciążenia serii, pakiety, e-maile): `CRON_SECRET` musi być ten sam w `.env.local` i w Vercelu, potem jednorazowo:
   `npx tsx scripts/schedule-cron.mts https://…` — skrypt sprawdza, że endpoint przyjmuje sekret, i zapisuje zadania `korki-app-*` w pg_cron. Stan widać w panelu admina (Przegląd → Zadania w tle).
6. **E-maile (opcjonalnie):** `RESEND_API_KEY` i `EMAIL_FROM` w Vercelu. Bez nich e-maile lądują w logach funkcji Vercela.

**Demo end-to-end na produkcji:** rodzic szuka → rezerwuje → płaci kartą testową `4242 4242 4242 4242` (albo BLIK testowy) → korepetytor widzi lekcję i pisze w czacie → po lekcji oznacza ją i dodaje notatkę → rodzic wystawia opinię → admin uruchamia zadania (albo czeka na cron) → wypłata do korepetytora z podłączonym kontem Stripe.

Konta `@korkuj.test` mają hasło z Twojego `.env.local` — przed udostępnieniem adresu komuś spoza zespołu zmień hasło admina (`/konto/haslo`) albo zawieś konta demo.
