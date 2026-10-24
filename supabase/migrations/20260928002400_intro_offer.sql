-- Okres startowy: przez pierwsze dni po opublikowaniu profilu (settings.intro_offer.days) albo do daty
-- startu platformy (settings.intro_offer.until) korepetytor płaci tylko koszt płatności (settings.stripe_fee_estimate),
-- niezależnie od planu i źródła ucznia. Prowizja jest liczona i zapisywana przy rezerwacji, więc liczy się data rezerwacji.
-- Przy okazji: Pro + własny uczeń = koszt płatności (wcześniej 1 zł, czyli mniej niż płacimy Stripe).

alter table public.tutors add column intro_started_at timestamptz;
comment on column public.tutors.intro_started_at is 'Początek okresu startowego (pierwsza publikacja profilu); ustawia trigger, nie klient';

-- korepetytorzy już widoczni zaczynają okres startowy dziś
update public.tutors set intro_started_at = now() where status = 'active' and intro_started_at is null;

create function public.set_intro_started() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'active' and new.intro_started_at is null then
    new.intro_started_at := now();
  end if;
  return new;
end;
$$;

create trigger set_intro_started
  before insert or update of status on public.tutors
  for each row execute function public.set_intro_started();

insert into public.settings (key, value, description) values
  ('intro_offer', '{"days": 30, "until": null}'::jsonb,
   'Okres startowy: days = ile dni od pierwszej publikacji profilu korepetytor płaci tylko koszt płatności; until = data (ISO), do której dotyczy to wszystkich (start platformy), null = brak')
on conflict (key) do nothing;

update public.settings
set value = jsonb_set(value, '{pro_own}', '{"rate_bps": 150, "fixed_grosze": 100}'::jsonb), updated_at = now()
where key = 'fees';

/** Czy korepetytor (po dacie początku okresu startowego) jest teraz w okresie startowym. */
create function public.intro_active(p_started timestamptz) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((s.value ->> 'until')::timestamptz > now(), false)
      or (p_started is not null and p_started + make_interval(days => coalesce((s.value ->> 'days')::int, 0)) > now())
  from (select coalesce((select value from public.settings where key = 'intro_offer'), '{}'::jsonb) as value) s;
$$;

create function public.compute_platform_fee(
  p_price integer, p_plan public.tutor_plan, p_source public.student_source, p_intro_started_at timestamptz
) returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_price = 0 then 0
    when public.intro_active(p_intro_started_at) then least(
      p_price,
      round(p_price * (rule ->> 'rate_bps')::numeric / 10000)::integer + (rule ->> 'fixed_grosze')::integer
    )
    else public.compute_platform_fee(p_price, p_plan, p_source)
  end
  from (
    select coalesce((select value from public.settings where key = 'stripe_fee_estimate'), '{"rate_bps": 150, "fixed_grosze": 100}'::jsonb) as rule
  ) s;
$$;

create or replace function public.create_package_hold(
  p_payer_id uuid,
  p_student_id uuid,
  p_offering_id uuid,
  p_lessons_total smallint,
  p_starts_at timestamptz,
  p_duration_min smallint,
  p_mode public.lesson_mode,
  p_address text,
  p_notes text,
  p_amount integer,
  p_hold_minutes integer
)
returns table (booking_id uuid, lesson_id uuid, payment_id uuid, package_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_offering public.tutor_offerings;
  v_tutor public.tutors;
  v_source public.student_source;
  v_booking_id uuid;
  v_payment_id uuid;
  v_package_id uuid;
  v_lesson_id uuid;
  v_price integer;
  v_fee integer;
  v_discount integer;
  v_expected integer;
begin
  select * into v_offering from public.tutor_offerings where id = p_offering_id;
  if not found then raise exception 'offering_not_found' using errcode = 'P0002'; end if;
  select * into v_tutor from public.tutors where id = v_offering.tutor_id;
  if v_tutor.status <> 'active' then raise exception 'tutor_not_bookable' using errcode = '22023'; end if;
  if not exists (select 1 from public.students where id = p_student_id and parent_id = p_payer_id) then
    raise exception 'student_not_owned' using errcode = '42501';
  end if;
  if p_lessons_total not in (4, 8) then raise exception 'invalid_package_size' using errcode = '22023'; end if;
  if not (p_mode = any (v_offering.modes)) then raise exception 'mode_not_offered' using errcode = '22023'; end if;
  if p_starts_at <= now() then raise exception 'start_in_past' using errcode = '22023'; end if;

  -- cena pakietu liczona w bazie (defense in depth): N × cena lekcji − rabat korepetytora
  v_discount := case p_lessons_total when 4 then v_offering.package4_discount_pct else v_offering.package8_discount_pct end;
  v_expected := round(
    p_lessons_total * (case p_duration_min when 45 then v_offering.price_45 when 60 then v_offering.price_60 when 90 then v_offering.price_90 end)
    * (100 - v_discount) / 100.0
  )::integer;
  if v_expected is null then raise exception 'duration_not_offered' using errcode = '22023'; end if;
  if p_amount <> v_expected then raise exception 'invalid_amounts' using errcode = '22023'; end if;

  perform public.expire_stale_holds(v_tutor.id);

  insert into public.tutor_students (tutor_id, student_id, source)
  values (v_tutor.id, p_student_id, 'marketplace')
  on conflict (tutor_id, student_id) do nothing;
  select source into v_source from public.tutor_students where tutor_id = v_tutor.id and student_id = p_student_id;

  insert into public.bookings (payer_id, tutor_id, student_id, offering_id, type, duration_min, mode, notes,
                               total_amount, status, consumer_consent_at)
  values (p_payer_id, v_tutor.id, p_student_id, p_offering_id, 'package', p_duration_min, p_mode,
          nullif(trim(p_notes), ''), p_amount, 'pending', now())
  returning id into v_booking_id;

  insert into public.payments (booking_id, payer_id, amount, status)
  values (v_booking_id, p_payer_id, p_amount, 'pending')
  returning id into v_payment_id;

  insert into public.package_purchases (booking_id, student_id, tutor_id, lessons_total, lessons_used, valid_until, amount)
  values (v_booking_id, p_student_id, v_tutor.id, p_lessons_total, 0,
          now() + make_interval(days => public.setting_int('package_validity_days', 60)), p_amount)
  returning id into v_package_id;

  v_price := public.package_lesson_price(v_package_id);
  v_fee := public.compute_platform_fee(v_price, v_tutor.plan, v_source, v_tutor.intro_started_at);

  insert into public.lessons (booking_id, tutor_id, student_id, starts_at, ends_at, mode, address, status,
                              hold_expires_at, price, platform_fee, tutor_net, payment_id, package_purchase_id)
  values (v_booking_id, v_tutor.id, p_student_id, p_starts_at, p_starts_at + make_interval(mins => p_duration_min),
          p_mode, case p_mode when 'at_student' then nullif(trim(p_address), '') end, 'held',
          now() + make_interval(mins => p_hold_minutes), v_price, v_fee, v_price - v_fee, v_payment_id, v_package_id)
  returning id into v_lesson_id;

  update public.package_purchases set lessons_used = 1 where id = v_package_id;

  return query select v_booking_id, v_lesson_id, v_payment_id, v_package_id;
end;
$$;

create or replace function public.book_from_package(
  p_package_id uuid,
  p_payer_id uuid,
  p_starts_at timestamptz,
  p_mode public.lesson_mode,
  p_address text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_package public.package_purchases;
  v_booking public.bookings;
  v_tutor public.tutors;
  v_source public.student_source;
  v_price integer;
  v_fee integer;
  v_lesson_id uuid;
begin
  select * into v_package from public.package_purchases where id = p_package_id for update;
  if not found then raise exception 'package_not_found' using errcode = 'P0002'; end if;
  select * into v_booking from public.bookings where id = v_package.booking_id;
  if v_booking.payer_id <> p_payer_id then raise exception 'not_package_owner' using errcode = '42501'; end if;
  if v_booking.status <> 'confirmed' or v_package.status <> 'active' then raise exception 'package_not_active' using errcode = '22023'; end if;
  if v_package.lessons_used >= v_package.lessons_total then raise exception 'package_used_up' using errcode = '22023'; end if;
  if p_starts_at <= now() then raise exception 'start_in_past' using errcode = '22023'; end if;
  if p_starts_at >= v_package.valid_until then raise exception 'package_expires_before_lesson' using errcode = '22023'; end if;
  if not exists (select 1 from public.tutor_offerings o where o.id = v_booking.offering_id and p_mode = any (o.modes)) then
    raise exception 'mode_not_offered' using errcode = '22023';
  end if;

  select * into v_tutor from public.tutors where id = v_package.tutor_id;
  if v_tutor.status <> 'active' then raise exception 'tutor_not_bookable' using errcode = '22023'; end if;
  select source into v_source from public.tutor_students where tutor_id = v_tutor.id and student_id = v_package.student_id;

  perform public.expire_stale_holds(v_tutor.id);

  v_price := public.package_lesson_price(p_package_id);
  v_fee := public.compute_platform_fee(v_price, v_tutor.plan, coalesce(v_source, 'marketplace'), v_tutor.intro_started_at);

  insert into public.lessons (booking_id, tutor_id, student_id, starts_at, ends_at, mode, address, status,
                              price, platform_fee, tutor_net, payment_id, package_purchase_id)
  select v_booking.id, v_tutor.id, v_package.student_id, p_starts_at,
         p_starts_at + make_interval(mins => v_booking.duration_min), p_mode,
         case p_mode when 'at_student' then nullif(trim(p_address), '') end, 'confirmed',
         v_price, v_fee, v_price - v_fee, p.id, p_package_id
  from public.payments p where p.booking_id = v_booking.id and p.lesson_id is null
  returning id into v_lesson_id;

  perform public.finalize_confirmed_lesson(v_lesson_id);
  update public.package_purchases set lessons_used = lessons_used + 1 where id = p_package_id;
  return v_lesson_id;
end;
$$;

create or replace function public.create_series_hold(
  p_payer_id uuid,
  p_student_id uuid,
  p_offering_id uuid,
  p_starts timestamptz[],
  p_duration_min smallint,
  p_mode public.lesson_mode,
  p_address text,
  p_notes text,
  p_series_payment public.series_payment,
  p_price integer,
  p_hold_minutes integer
)
returns table (booking_id uuid, payment_id uuid, lesson_ids uuid[])
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_offering public.tutor_offerings;
  v_tutor public.tutors;
  v_source public.student_source;
  v_booking_id uuid;
  v_payment_id uuid;
  v_fee integer;
  v_ids uuid[] := '{}';
  v_id uuid;
  v_start timestamptz;
  v_i integer := 0;
  v_expected integer;
begin
  select * into v_offering from public.tutor_offerings where id = p_offering_id;
  if not found then raise exception 'offering_not_found' using errcode = 'P0002'; end if;
  select * into v_tutor from public.tutors where id = v_offering.tutor_id;
  if v_tutor.status <> 'active' then raise exception 'tutor_not_bookable' using errcode = '22023'; end if;
  if not exists (select 1 from public.students where id = p_student_id and parent_id = p_payer_id) then
    raise exception 'student_not_owned' using errcode = '42501';
  end if;
  if coalesce(array_length(p_starts, 1), 0) < 2 or array_length(p_starts, 1) > 26 then
    raise exception 'invalid_series_length' using errcode = '22023';
  end if;
  if not (p_mode = any (v_offering.modes)) then raise exception 'mode_not_offered' using errcode = '22023'; end if;
  v_expected := case p_duration_min when 45 then v_offering.price_45 when 60 then v_offering.price_60 when 90 then v_offering.price_90 end;
  if v_expected is null then raise exception 'duration_not_offered' using errcode = '22023'; end if;
  if p_price <> v_expected then raise exception 'invalid_amounts' using errcode = '22023'; end if;

  perform public.expire_stale_holds(v_tutor.id);

  insert into public.tutor_students (tutor_id, student_id, source)
  values (v_tutor.id, p_student_id, 'marketplace')
  on conflict (tutor_id, student_id) do nothing;
  select source into v_source from public.tutor_students where tutor_id = v_tutor.id and student_id = p_student_id;
  v_fee := public.compute_platform_fee(p_price, v_tutor.plan, v_source, v_tutor.intro_started_at);

  insert into public.bookings (payer_id, tutor_id, student_id, offering_id, type, duration_min, mode, notes,
                               series_payment, series_weeks, total_amount, status, consumer_consent_at)
  values (p_payer_id, v_tutor.id, p_student_id, p_offering_id, 'series', p_duration_min, p_mode, nullif(trim(p_notes), ''),
          p_series_payment, array_length(p_starts, 1),
          p_price * array_length(p_starts, 1), 'pending', now())
  returning id into v_booking_id;

  insert into public.payments (booking_id, payer_id, amount, status)
  values (v_booking_id, p_payer_id,
          case when p_series_payment = 'upfront' then p_price * array_length(p_starts, 1) else p_price end,
          'pending')
  returning id into v_payment_id;

  foreach v_start in array p_starts loop
    if v_start <= now() then raise exception 'start_in_past' using errcode = '22023'; end if;
    v_i := v_i + 1;
    insert into public.lessons (booking_id, tutor_id, student_id, starts_at, ends_at, mode, address, status,
                                hold_expires_at, price, platform_fee, tutor_net, payment_id)
    values (
      v_booking_id, v_tutor.id, p_student_id, v_start, v_start + make_interval(mins => p_duration_min), p_mode,
      case p_mode when 'at_student' then nullif(trim(p_address), '') end,
      case when p_series_payment = 'upfront' or v_i = 1 then 'held'::public.lesson_status else 'scheduled' end,
      case when p_series_payment = 'upfront' or v_i = 1 then now() + make_interval(mins => p_hold_minutes) end,
      p_price, v_fee, p_price - v_fee,
      case when p_series_payment = 'upfront' or v_i = 1 then v_payment_id end
    )
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;

  return query select v_booking_id, v_payment_id, v_ids;
end;
$$;
