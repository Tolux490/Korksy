-- Dane referencyjne (przedmioty, settings) są w migracjach, bo potrzebne są też na produkcji.
-- Konta testowe tworzy `npm run db:seed` przez Auth Admin API (scripts/seed.ts),
-- dzięki czemu seed działa tak samo lokalnie i w chmurze.
select 1;
