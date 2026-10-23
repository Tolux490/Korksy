-- Korkuj M1: dane referencyjne (przedmioty i konfiguracja biznesowa).
-- Są w migracji, a nie w seed.sql, bo potrzebne są też na produkcji.

insert into public.subjects (name, slug, category) values
  ('Matematyka', 'matematyka', 'ścisłe'),
  ('Fizyka', 'fizyka', 'ścisłe'),
  ('Chemia', 'chemia', 'przyrodnicze'),
  ('Biologia', 'biologia', 'przyrodnicze'),
  ('Język polski', 'polski', 'humanistyczne'),
  ('Język angielski', 'angielski', 'języki'),
  ('Język niemiecki', 'niemiecki', 'języki'),
  ('Język hiszpański', 'hiszpanski', 'języki'),
  ('Informatyka', 'informatyka', 'ścisłe'),
  ('Historia', 'historia', 'humanistyczne'),
  ('Geografia', 'geografia', 'przyrodnicze');

-- Wszystkie wartości biznesowe czytamy stąd (SPEC.md: "nie hardkoduj").
-- Stawki w punktach bazowych (1500 bps = 15%), kwoty w groszach.
insert into public.settings (key, value, description) values
  ('fees', '{
      "free_marketplace": {"rate_bps": 1500, "fixed_grosze": 0},
      "free_own": {"rate_bps": 300, "fixed_grosze": 100},
      "pro": {"rate_bps": 250, "fixed_grosze": 100}
    }'::jsonb,
   'Opłata platformy: round(cena * rate_bps / 10000) + fixed_grosze, nie więcej niż cena'),
  ('pro_monthly_price_grosze', '9900', 'Abonament Pro (informacyjnie; cenę pobiera Stripe z STRIPE_PRO_PRICE_ID)'),
  ('free_monthly_lesson_cap', 'null', 'Limit lekcji w planie Free na miesiąc; null = bez limitu (przełącznik A/B)'),
  ('hold_minutes', '35', 'Blokada slotu held: sesja Checkout + 5 min zapasu'),
  ('checkout_session_minutes', '30', 'Czas życia sesji Stripe Checkout (minimum Stripe: 30)'),
  ('async_payment_hold_h', '24', 'Przedłużenie blokady przy płatności asynchronicznej'),
  ('default_cancellation_window_h', '24', 'Domyślne okno bezpłatnego odwołania W'),
  ('first_lesson_free_cancel_h', '2', 'Pierwsza lekcja z nowym korepetytorem: bezpłatne odwołanie do tylu godzin przed'),
  ('manual_accept_window_h', '12', 'Czas na ręczną akceptację rezerwacji przez korepetytora'),
  ('auto_complete_after_h', '24', 'Automatyczne oznaczenie lekcji jako odbytej po końcu'),
  ('dispute_window_h', '48', 'Okno zgłoszenia problemu i opóźnienia wypłaty'),
  ('package_discounts_pct', '{"4": 5, "8": 10}', 'Domyślne rabaty pakietów'),
  ('package_validity_days', '60', 'Ważność pakietu'),
  ('series_charge_before_h', '72', 'Obciążenie karty / wysłanie linku BLIK przed lekcją serii'),
  ('series_payment_reminder_h', '36', 'Ponowne przypomnienie o płatności za lekcję serii'),
  ('series_payment_deadline_h', '24', 'Brak płatności do tylu godzin przed lekcją zwalnia termin'),
  ('pro_grace_days', '7', 'Dni łaski po nieudanej płatności za Pro'),
  ('tutor_no_show_suspend_after', '3', 'Liczba nieobecności korepetytora skutkująca zawieszeniem'),
  ('trial_free_limit_per_pair', '1', 'Darmowe lekcje próbne na parę uczeń + korepetytor'),
  ('unregistered_business_quarterly_limit_grosze', '1081350',
   'Limit działalności nierejestrowanej na kwartał (225% minimalnego wynagrodzenia). DO WERYFIKACJI co roku.'),
  ('unregistered_business_warn_pct', '80', 'Ostrzeżenie przy tym procencie limitu'),
  ('review_request', '{"lesson_numbers": [1, 3], "every": 10, "delay_h": 2}', 'Kiedy prosić o opinię'),
  ('meeting_link_open_min_before', '10', 'Link do lekcji online aktywny tyle minut przed startem'),
  ('new_tutor_rank_bonus', '{"value": 0.1, "days": 30}', 'Bonus rankingowy dla nowych korepetytorów'),
  ('rank_weights', '{
      "rating": 0.35, "lessons_90d": 0.25, "response_24h": 0.15,
      "reliability": 0.10, "profile_completeness": 0.10, "pro": 0.05
    }'::jsonb, 'Wagi rank_score'),
  ('super_tutor', '{"min_lessons_90d": 20, "min_rating": 4.8, "max_cancel_pct": 3, "max_avg_response_h": 12}',
   'Warunki znaczka Superkorepetytor');
