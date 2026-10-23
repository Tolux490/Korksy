-- Korki M4: rezerwacja z płatnością (SPEC.md "Rezerwacja (kolejność operacji)" i "Webhooki").
-- Wszystkie funkcje tylko dla service role: woła je serwer aplikacji (akcje, webhook Stripe, cron).

-- ---------------------------------------------------------------------------
-- Konfiguracja i kolumny
-- ---------------------------------------------------------------------------

-- Od M4 wypłaty Stripe istnieją — w wyszukiwarce tylko korepetytorzy z podłączonym kontem (SPEC).
update public.settings
set value = 'true',
    description = 'W wyszukiwarce tylko korepetytorzy z podłączonymi wypłatami Stripe (payouts_enabled).'
where key = 'search_requires_payouts';

alter table public.tutors add column stripe_requirements text[] not null default '{}';

-- Zgoda konsumencka: żądanie rozpoczęcia usługi przed upływem 14 dni (SPEC.md "Prawo konsumenckie")
alter table public.bookings add column consumer_consent_at timestamptz;

create index lessons_held_expiry_idx on public.lessons (hold_expires_at) where status = 'held';

-- ---------------------------------------------------------------------------
-- Wygasanie blokad
-- ---------------------------------------------------------------------------

-- held po terminie → expired (cron co 5 min + "leniwie" przed każdą nową blokadą).
create function public.expire_stale_holds(p_tutor_id uuid default null) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select id from public.lessons
    where status = 'held' and hold_expires_at < now()
      and (p_tutor_id is null or tutor_id = p_tutor_id)
    for update skip locked
  loop
    perform public.transition_lesson(v_id, 'expired', null, 'hold_expired');
    v_count := v_count + 1;
  end loop;

  update public.bookings b
  set status = 'expired'
  where b.status = 'pending'
    and exists (select 1 from public.lessons l where l.booking_id = b.id)
    and not exists (select 1 from public.lessons l where l.booking_id = b.id and l.status <> 'expired');

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Utworzenie rezerwacji z blokadą terminu
-- ---------------------------------------------------------------------------

-- Cena i podział liczy serwer (computeSplit z settings), tu tylko sprawdzamy spójność
-- i zapisujemy wszystko w jednej transakcji. Kolizję terminu rozstrzyga constraint
-- lessons_no_overlap (błąd 23P01 = termin właśnie zajęty).
-- p_confirm_now: darmowa lekcja próbna — bez Stripe, od razu confirmed (SPEC: Rezerwacja pkt 6).
create function public.create_booking_hold(
  p_payer_id uuid,
  p_student_id uuid,
  p_offering_id uuid,
  p_type public.booking_type,
  p_starts_at timestamptz,
  p_duration_min smallint,
  p_mode public.lesson_mode,
  p_notes text,
  p_address text,
  p_price integer,
  p_platform_fee integer,
  p_tutor_net integer,
  p_hold_minutes integer,
  p_confirm_now boolean default false
)
returns table (booking_id uuid, lesson_id uuid, payment_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offering public.tutor_offerings;
  v_tutor public.tutors;
  v_payer_role public.user_role;
  v_booking_id uuid;
  v_lesson_id uuid;
  v_payment_id uuid;
begin
  select * into v_offering from public.tutor_offerings where id = p_offering_id;
  if not found then raise exception 'offering_not_found' using errcode = 'P0002'; end if;

  select * into v_tutor from public.tutors where id = v_offering.tutor_id;
  if v_tutor.status <> 'active' then raise exception 'tutor_not_bookable' using errcode = '22023'; end if;

  select role into v_payer_role from public.profiles where id = p_payer_id and not is_suspended;
  if v_payer_role is null or v_payer_role not in ('parent', 'adult_student') then
    raise exception 'payer_not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.students where id = p_student_id and parent_id = p_payer_id) then
    raise exception 'student_not_owned' using errcode = '42501';
  end if;
  if p_type not in ('single', 'trial') then raise exception 'type_not_supported_yet' using errcode = '22023'; end if;
  if not (p_mode = any (v_offering.modes)) then raise exception 'mode_not_offered' using errcode = '22023'; end if;
  -- CASE w nawiasie: parser IF w PL/pgSQL kończy warunek na pierwszym THEN
  if (case p_duration_min when 45 then v_offering.price_45 when 60 then v_offering.price_60 when 90 then v_offering.price_90 end) is null then
    raise exception 'duration_not_offered' using errcode = '22023';
  end if;
  if p_starts_at <= now() then raise exception 'start_in_past' using errcode = '22023'; end if;
  if p_price < 0 or p_platform_fee + p_tutor_net <> p_price then raise exception 'invalid_amounts' using errcode = '22023'; end if;
  if p_confirm_now and (p_type <> 'trial' or p_price <> 0) then raise exception 'confirm_now_only_for_free_trial' using errcode = '22023'; end if;

  if p_type = 'trial' and exists (
    select 1 from public.bookings b
    where b.student_id = p_student_id and b.tutor_id = v_tutor.id and b.type = 'trial'
      and b.status not in ('cancelled', 'expired')
  ) then
    raise exception 'trial_already_used' using errcode = '23505';
  end if;

  perform public.expire_stale_holds(v_tutor.id);

  insert into public.tutor_students (tutor_id, student_id, source)
  values (v_tutor.id, p_student_id, 'marketplace')
  on conflict (tutor_id, student_id) do nothing;

  insert into public.bookings (payer_id, tutor_id, student_id, offering_id, type, duration_min, mode, notes,
                               total_amount, status, consumer_consent_at)
  values (p_payer_id, v_tutor.id, p_student_id, p_offering_id, p_type, p_duration_min, p_mode, nullif(trim(p_notes), ''),
          p_price, case when p_confirm_now then 'confirmed'::public.booking_status else 'pending' end, now())
  returning id into v_booking_id;

  if p_price > 0 then
    insert into public.payments (booking_id, payer_id, amount, status)
    values (v_booking_id, p_payer_id, p_price, 'pending')
    returning id into v_payment_id;
  end if;

  insert into public.lessons (booking_id, tutor_id, student_id, starts_at, ends_at, mode, address, status,
                              hold_expires_at, price, platform_fee, tutor_net, payment_id)
  values (
    v_booking_id, v_tutor.id, p_student_id, p_starts_at,
    p_starts_at + make_interval(mins => p_duration_min),
    p_mode,
    case p_mode when 'at_student' then nullif(trim(p_address), '') end,
    case when p_confirm_now then 'confirmed'::public.lesson_status else 'held' end,
    case when p_confirm_now then null else now() + make_interval(mins => p_hold_minutes) end,
    p_price, p_platform_fee, p_tutor_net, v_payment_id
  )
  returning id into v_lesson_id;

  if p_confirm_now then
    perform public.finalize_confirmed_lesson(v_lesson_id);
  end if;

  return query select v_booking_id, v_lesson_id, v_payment_id;
end;
$$;

-- Po potwierdzeniu: link do lekcji online (Jitsi) albo adres korepetytora — adres
-- stacjonarny widać dopiero po opłaceniu (SPEC.md "Ochrona", pkt 3).
create function public.finalize_confirmed_lesson(p_lesson_id uuid) returns void
language sql
security definer
set search_path = ''
as $$
  update public.lessons l
  set meeting_url = case when l.mode = 'online'
        then coalesce(l.meeting_url, 'https://meet.jit.si/korki-' || replace(gen_random_uuid()::text, '-', ''))
      end,
      address = case l.mode
        when 'at_tutor' then (select t.address from public.tutors t where t.id = l.tutor_id)
        else l.address
      end
  where l.id = p_lesson_id;
$$;

-- ---------------------------------------------------------------------------
-- Wynik płatności (webhook Stripe albo powrót z Checkout — obie ścieżki idempotentne)
-- ---------------------------------------------------------------------------

-- Opłacone: held → confirmed. Spóźniona płatność: expired → confirmed, jeśli termin
-- wolny; inaczej outcome = 'conflict' i serwer robi automatyczny zwrot.
create function public.confirm_booking_payment(
  p_booking_id uuid,
  p_session_id text,
  p_payment_intent_id text,
  p_charge_id text,
  p_method text,
  p_amount integer
)
returns table (lesson_id uuid, outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_payment_id uuid;
  v_lesson public.lessons;
  v_confirmed integer := 0;
  v_conflicts integer := 0;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'booking_not_found' using errcode = 'P0002'; end if;

  update public.payments
  set status = 'succeeded',
      stripe_checkout_session_id = coalesce(stripe_checkout_session_id, p_session_id),
      stripe_payment_intent_id = p_payment_intent_id,
      stripe_charge_id = p_charge_id,
      method = p_method,
      needs_attention = needs_attention or amount <> p_amount
  where booking_id = p_booking_id and status in ('pending', 'failed')
  returning id into v_payment_id;

  for v_lesson in select * from public.lessons where booking_id = p_booking_id order by starts_at for update loop
    if v_lesson.status in ('held', 'expired') then
      begin
        perform public.transition_lesson(
          v_lesson.id, 'confirmed', v_booking.payer_id,
          case when v_lesson.status = 'expired' then 'late_payment' else 'payment_succeeded' end
        );
        perform public.finalize_confirmed_lesson(v_lesson.id);
        v_confirmed := v_confirmed + 1;
        lesson_id := v_lesson.id; outcome := 'confirmed';
      exception when exclusion_violation then
        v_conflicts := v_conflicts + 1;
        lesson_id := v_lesson.id; outcome := 'conflict';
      end;
    else
      lesson_id := v_lesson.id; outcome := 'already';
    end if;
    return next;
  end loop;

  if v_confirmed > 0 then
    update public.bookings set status = 'confirmed' where id = p_booking_id and status in ('pending', 'expired');
    update public.tutor_students set first_paid_at = coalesce(first_paid_at, now())
    where tutor_id = v_booking.tutor_id and student_id = v_booking.student_id;
    update public.conversations set contact_unlocked = true
    where tutor_id = v_booking.tutor_id and parent_id = v_booking.payer_id;
  end if;

  -- zapłacone za termin, którego nie da się już dać: zwrot robi serwer; do tego czasu flaga dla admina
  if v_conflicts > 0 then
    update public.payments set needs_attention = true where booking_id = p_booking_id;
  end if;
end;
$$;

-- Płatność asynchroniczna (np. przelew P24) w toku: przedłuż blokadę (SPEC: Rezerwacja pkt 4).
create function public.extend_booking_hold(p_booking_id uuid, p_hours integer) returns void
language sql
security definer
set search_path = ''
as $$
  update public.lessons
  set hold_expires_at = greatest(hold_expires_at, now() + make_interval(hours => p_hours))
  where booking_id = p_booking_id and status = 'held';
$$;

-- Płatność nieudana / sesja Checkout wygasła: held → expired, termin wraca.
create function public.fail_booking_payment(p_booking_id uuid, p_reason text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in select id from public.lessons where booking_id = p_booking_id and status = 'held' for update loop
    perform public.transition_lesson(v_id, 'expired', null, p_reason);
  end loop;
  update public.payments set status = 'failed' where booking_id = p_booking_id and status = 'pending';
  update public.bookings set status = 'expired' where id = p_booking_id and status = 'pending';
end;
$$;

-- ---------------------------------------------------------------------------
-- Wolne terminy: blokada po terminie nie zajmuje już slotu
-- ---------------------------------------------------------------------------

create or replace function public.slot_inputs(p_tutor_id uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'settings', jsonb_build_object(
      'buffer_min', t.buffer_min,
      'min_notice_h', t.min_notice_h,
      'max_horizon_days', t.max_horizon_days,
      'slot_step_min', t.slot_step_min
    ),
    'rules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'weekday', r.weekday,
        'start', to_char(r.start_time, 'HH24:MI'),
        'end', to_char(r.end_time, 'HH24:MI')
      ) order by r.weekday, r.start_time)
      from public.availability_rules r
      where r.tutor_id = t.id
    ), '[]'::jsonb),
    'exceptions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', e.date,
        'type', e.type,
        'start', to_char(e.start_time, 'HH24:MI'),
        'end', to_char(e.end_time, 'HH24:MI')
      ) order by e.date)
      from public.availability_exceptions e
      where e.tutor_id = t.id
        and e.date between (p_from at time zone 'Europe/Warsaw')::date - 1
                       and (p_to at time zone 'Europe/Warsaw')::date + 1
    ), '[]'::jsonb),
    'busy', coalesce((
      select jsonb_agg(jsonb_build_object(
        'start', to_char(l.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'end', to_char(l.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      ) order by l.starts_at)
      from public.lessons l
      where l.tutor_id = t.id
        and (l.status in ('scheduled', 'confirmed') or (l.status = 'held' and l.hold_expires_at > now()))
        and l.starts_at < p_to + interval '1 day'
        and l.ends_at > p_from - interval '1 day'
    ), '[]'::jsonb)
  )
  from public.tutors t
  where t.id = p_tutor_id
    and (t.status = 'active' or t.id = (select auth.uid()))
    and p_to > p_from
    and p_to - p_from <= interval '62 days';
$$;

grant execute on function
  public.expire_stale_holds(uuid),
  public.create_booking_hold(uuid, uuid, uuid, public.booking_type, timestamptz, smallint, public.lesson_mode,
    text, text, integer, integer, integer, integer, boolean),
  public.finalize_confirmed_lesson(uuid),
  public.confirm_booking_payment(uuid, text, text, text, text, integer),
  public.extend_booking_hold(uuid, integer),
  public.fail_booking_payment(uuid, text)
to service_role;

-- ---------------------------------------------------------------------------
-- Uprawnienia do funkcji — naprawa luki z M1
-- ---------------------------------------------------------------------------
-- Postgres domyślnie daje EXECUTE każdej nowej funkcji roli PUBLIC. Migracja M1
-- odbierała to przez "ALTER DEFAULT PRIVILEGES IN SCHEMA public", ale globalnego
-- EXECUTE dla PUBLIC nie da się odebrać per schemat — funkcje z M2–M4 były więc
-- wykonywalne dla anon/authenticated (m.in. confirm_booking_payment).
-- Odbieramy globalny domyślny grant i czyścimy wszystkie istniejące funkcje;
-- anon/authenticated dostają EXECUTE wyłącznie z listy poniżej.
-- Test: tests/db/privileges.test.ts pilnuje tej listy.

alter default privileges revoke execute on functions from public;
alter default privileges revoke execute on functions from anon, authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  -- funkcje wołane w politykach RLS
  public.current_user_role(),
  public.is_admin(),
  public.is_payer_of_student(uuid),
  public.is_student_user(uuid),
  public.tutor_has_student(uuid),
  public.is_active_tutor(uuid),
  public.can_view_lesson(uuid),
  public.is_lesson_tutor(uuid),
  -- publiczne API do odczytu
  public.search_tutors(text, public.student_level, public.lesson_mode, text, text, double precision,
    double precision, double precision, integer, smallint[], text[], numeric, boolean, boolean, text,
    integer, integer),
  public.tutor_availability_summary(uuid),
  public.slot_inputs(uuid, timestamptz, timestamptz),
  -- czyste funkcje pomocnicze używane przez powyższe
  public.offering_price_60(public.tutor_offerings),
  public.distance_km(double precision, double precision, double precision, double precision),
  public.day_part_range(text),
  public.slugify(text),
  public.public_display_name(text),
  -- wołana w CHECK na tutors (bio, wykształcenie) z uprawnieniami zapisującego
  public.find_contact_info(text)
to anon, authenticated;
