@AGENTS.md

# Korksy — zasady projektu

Specyfikacja produktu: `SPEC.md` (źródło prawdy; budujemy etapami M1–M8 z sekcji „Plan budowy”).
Ustalenia właściciela, zasady pracy i lista zadań: `docs/PRZEKAZANIE.md` (czytać przed pracą, nowe ustalenia dopisywać tam).
Interfejs po polsku, mobile-first (390 px), czas `Europe/Warsaw`, kwoty w groszach (integer).

## Baza (supabase/migrations)

- Każda nowa tabela: `enable row level security`, **jawne granty** (domyślne dla anon/authenticated są odebrane w `20260928000300_rls.sql`), polityki. Brak grantu = `permission denied`, nie pusta lista.
- Kolumny, których użytkownik nie może zmieniać we własnym wierszu (status, plan, rola, kwoty) — chronimy grantami kolumnowymi, nie polityką.
- `lessons.status` zmienia wyłącznie `public.transition_lesson(...)` (trigger `guard_lesson_status` blokuje resztę, także service role). Dozwolone przejścia: `lesson_transition_allowed`.
- Funkcje: `security definer` + `set search_path = ''` + pełne nazwy (`public.x`). Nowe funkcje są domyślnie tylko dla serwera (globalne `alter default privileges ... revoke execute ... from public` w migracji M4 — per-schemat NIE wystarcza). Funkcja dla klienta = `grant execute ... to anon, authenticated` + dopisanie do listy w `tests/db/privileges.test.ts`. Funkcje wołane w CHECK/politykach muszą być wykonywalne dla zapisującego.
- Płatności: logika zdarzeń w `src/lib/booking/payment-events.ts` (czysta, testowana na atrapach), zapis w funkcjach SQL `create_booking_hold` / `confirm_booking_payment` / `fail_booking_payment` (idempotentne). Webhook i powrót z Checkout wołają ten sam kod.
- Wartości biznesowe (prowizje, okna czasowe) w tabeli `settings`, nie w kodzie.
- Migracji nie edytujemy po wgraniu na wspólną bazę — dodajemy nową.

## Kod

- Next.js 16: `proxy.ts` zamiast `middleware.ts`; `cookies()`, `params`, `searchParams` są asynchroniczne. Przed użyciem nieznanego API czytaj `node_modules/next/dist/docs/`.
- `@/lib/supabase/server` (RLS, zalogowany użytkownik) w Server Components/Actions; `@/lib/supabase/admin` (service role) tylko tam, gdzie SPEC wymaga zapisu przez serwer.
- Role sprawdza `requireRole()` w layoutach sekcji i w każdej server action.
- Każda akcja admina zmieniająca dane: komentarz/powód + wpis `logAdminAction()` (`src/lib/admin.ts`) albo insert do `admin_audit_log` w funkcji SQL.
- Walidacja wejścia: Zod v4 (`z.email()`, `{ error: "..." }`).
- Akcje, które da się nadużyć (logowanie, wysyłka, rezerwacja, eksport): `allow()` z `src/lib/rate-limit.ts` przed właściwą pracą.
- Nowe dane osobowe w bazie → uwzględnij je w `anonymize_account` (usunięcie konta) i w eksporcie `/api/konto/eksport`.

## Testy

- `npm test` — Vitest. Testy bazy w `tests/db/` stawiają PGlite z atrapą Supabase (`supabase-stub.sql`) i uruchamiają prawdziwe migracje. Nowa migracja → test w `tests/db/`.
- Jeśli migracja używa czegoś spoza atrapy (np. `storage`, `pg_cron`, publikacja realtime), rozszerz `supabase-stub.sql`.
- Przed zakończeniem pracy: `npm run typecheck && npm run lint && npm test`.
