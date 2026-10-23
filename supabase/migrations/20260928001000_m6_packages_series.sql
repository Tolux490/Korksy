-- Korki M6: pakiety 4/8 lekcji, serie cotygodniowe (z góry albo co tydzień z karty).
-- Abonament Pro korzysta z istniejącej tabeli subscriptions (synchronizacja z webhooków Stripe).

-- ---------------------------------------------------------------------------
-- Kolumny
-- ---------------------------------------------------------------------------

alter table public.package_purchases
  add column status text not null default 'active' check (status in ('active', 'expired')),
  add column refunded_amount integer not null default 0 check (refunded_amount >= 0);

-- Seria "co tydzień": zapisana karta do obciążeń off-session
alter table public.bookings
  add column series_weeks smallint check (series_weeks between 2 and 26),
  add column stripe_payment_method_id text;

-- Płatność za jedną lekcję serii (tygodniowe obciążenie albo link "Opłać")
alter table public.payments add column lesson_id uuid references public.lessons (id) on delete restrict;
create unique index payments_one_open_per_lesson on public.payments (lesson_id)
  where lesson_id is not null and status in ('pending', 'succeeded');

-- ---------------------------------------------------------------------------
-- Opłata platformy w SQL (lustro computeSplit z src/lib/money/split.ts,
-- zgodność sprawdza tests/db/packages.test.ts na tych samych przypadkach)
-- ---------------------------------------------------------------------------

create function public.compute_platform_fee(p_price integer, p_plan public.tutor_plan, p_source public.student_source)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_price = 0 then 0 else least(
    p_price,
    round(p_price * (rule ->> 'rate_bps')::numeric / 10000)::integer + (rule ->> 'fixed_grosze')::integer
  ) end
  from (
    select value -> case when p_plan = 'pro' then 'pro' when p_source = 'own' then 'free_own' else 'free_marketplace' end as rule
    from public.settings where key = 'fees'
  ) s;
$$;

-- Cena lekcji z pakietu: amount / N (w dół), ostatnia bierze resztę z zaokrągleń,
-- tak żeby suma lekcji = cena pakietu (SPEC.md "Wypłata po lekcji", pkt 4).
create function public.package_lesson_price(p_package_id uuid) returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p.lessons_used = p.lessons_total - 1 then p.amount - coalesce((
      select sum(l.price) from public.lessons l
      where l.package_purchase_id = p.id and l.status not in ('cancelled', 'expired')
    ), 0)::integer
    else p.amount / p.lessons_total
  end
  from public.package_purchases p
  where p.id = p_package_id;
$$;

-- ---------------------------------------------------------------------------
-- Pakiet: zakup razem z pierwszą lekcją
-- ---------------------------------------------------------------------------

create function public.create_package_hold(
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
  v_fee := public.compute_platform_fee(v_price, v_tutor.plan, v_source);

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

-- Kolejna lekcja z opłaconego pakietu: od razu confirmed, bez płatności.
create function public.book_from_package(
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
  v_fee := public.compute_platform_fee(v_price, v_tutor.plan, coalesce(v_source, 'marketplace'));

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

-- Pakiety po terminie ważności: proporcjonalny zwrot za niewykorzystane lekcje.
create function public.packages_to_expire()
returns table (package_id uuid, payment_id uuid, payment_intent_id text, refund_amount integer)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, pay.id, pay.stripe_payment_intent_id,
         greatest(0, p.amount - coalesce((
           select sum(l.price) from public.lessons l
           where l.package_purchase_id = p.id and l.status not in ('cancelled', 'expired')
         ), 0))::integer
  from public.package_purchases p
  join public.bookings b on b.id = p.booking_id and b.status = 'confirmed'
  join public.payments pay on pay.booking_id = b.id and pay.lesson_id is null and pay.status in ('succeeded', 'partially_refunded')
  where p.status = 'active' and p.valid_until < now();
$$;

create function public.record_package_expiry(p_package_id uuid, p_refund_amount integer, p_stripe_refund_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment_id uuid;
begin
  update public.package_purchases set status = 'expired', refunded_amount = p_refund_amount
  where id = p_package_id and status = 'active';
  if p_refund_amount > 0 then
    select pay.id into v_payment_id
    from public.package_purchases p join public.payments pay on pay.booking_id = p.booking_id and pay.lesson_id is null
    where p.id = p_package_id;
    insert into public.refunds (payment_id, amount, stripe_refund_id, reason)
    values (v_payment_id, p_refund_amount, p_stripe_refund_id, 'package_expired')
    on conflict (stripe_refund_id) do nothing;
    update public.payments set status = 'partially_refunded' where id = v_payment_id and status = 'succeeded';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Seria cotygodniowa
-- ---------------------------------------------------------------------------

-- p_starts: terminy po odfiltrowaniu zajętych tygodni (serwer pokazuje je rodzicowi przed płatnością).
-- upfront: wszystkie lekcje held + jedna płatność za całość.
-- weekly:  pierwsza held + płatność, reszta scheduled (obciążenie karty 72 h przed każdą).
create function public.create_series_hold(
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
  v_fee := public.compute_platform_fee(p_price, v_tutor.plan, v_source);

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

-- Płatność za jedną lekcję serii (obciążenie karty albo link "Opłać").
create function public.create_lesson_payment(p_lesson_id uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
  v_booking public.bookings;
  v_id uuid;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id for update;
  if v_lesson.status <> 'scheduled' then raise exception 'lesson_not_scheduled' using errcode = '22023'; end if;
  select id into v_id from public.payments where lesson_id = p_lesson_id and status = 'pending';
  if v_id is not null then return v_id; end if;
  select * into v_booking from public.bookings where id = v_lesson.booking_id;
  insert into public.payments (booking_id, payer_id, amount, status, lesson_id)
  values (v_booking.id, v_booking.payer_id, v_lesson.price, 'pending', p_lesson_id)
  returning id into v_id;
  return v_id;
end;
$$;

-- scheduled → confirmed po udanej płatności za tę lekcję.
create function public.confirm_lesson_payment(
  p_lesson_id uuid,
  p_payment_intent_id text,
  p_charge_id text,
  p_method text,
  p_amount integer,
  p_session_id text default null
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
  v_payment_id uuid;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id for update;
  update public.payments
  set status = 'succeeded', stripe_payment_intent_id = p_payment_intent_id, stripe_charge_id = p_charge_id,
      method = p_method, stripe_checkout_session_id = coalesce(stripe_checkout_session_id, p_session_id),
      needs_attention = needs_attention or amount <> p_amount
  where lesson_id = p_lesson_id and status in ('pending', 'failed')
  returning id into v_payment_id;
  if v_payment_id is null then
    select id into v_payment_id from public.payments where lesson_id = p_lesson_id and status = 'succeeded';
  end if;

  if v_lesson.status = 'confirmed' then return 'already'; end if;
  if v_lesson.status not in ('scheduled', 'expired') then return 'conflict'; end if;
  begin
    update public.lessons set payment_id = v_payment_id where id = p_lesson_id;
    perform public.transition_lesson(p_lesson_id, 'confirmed', null,
      case when v_lesson.status = 'expired' then 'late_payment' else 'series_payment_succeeded' end);
    perform public.finalize_confirmed_lesson(p_lesson_id);
    return 'confirmed';
  exception when exclusion_violation then
    update public.payments set needs_attention = true where id = v_payment_id;
    return 'conflict';
  end;
end;
$$;

create function public.fail_lesson_payment(p_lesson_id uuid) returns void
language sql
security definer
set search_path = ''
as $$
  update public.payments set status = 'failed' where lesson_id = p_lesson_id and status = 'pending';
$$;

-- Do obciążenia teraz: scheduled, start w ciągu X h, zapisana karta, jeszcze bez próby płatności.
create function public.scheduled_lessons_due(p_within_hours integer)
returns table (lesson_id uuid, booking_id uuid, amount integer, customer_id text, payment_method_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, b.id, l.price, pr.stripe_customer_id, b.stripe_payment_method_id
  from public.lessons l
  join public.bookings b on b.id = l.booking_id
  join public.profiles pr on pr.id = b.payer_id
  where l.status = 'scheduled'
    and l.starts_at <= now() + make_interval(hours => p_within_hours)
    and l.starts_at > now() + make_interval(hours => public.setting_int('series_payment_deadline_h', 24))
    and b.stripe_payment_method_id is not null
    and pr.stripe_customer_id is not null
    and not exists (select 1 from public.payments p where p.lesson_id = l.id);
$$;

-- Brak płatności 24 h przed lekcją serii → termin wraca (SPEC.md "Produkty płatnicze", pkt 4).
create function public.expire_unpaid_scheduled() returns integer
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
    where status = 'scheduled'
      and starts_at - make_interval(hours => public.setting_int('series_payment_deadline_h', 24)) < now()
    for update skip locked
  loop
    perform public.transition_lesson(v_id, 'expired', null, 'series_payment_missing');
    update public.payments set status = 'failed' where lesson_id = v_id and status = 'pending';
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Potwierdzenie płatności: + pakiet (ważność od zapłaty) i karta serii
-- ---------------------------------------------------------------------------

drop function public.confirm_booking_payment(uuid, text, text, text, text, integer);

create function public.confirm_booking_payment(
  p_booking_id uuid,
  p_session_id text,
  p_payment_intent_id text,
  p_charge_id text,
  p_method text,
  p_amount integer,
  p_payment_method_id text default null
)
returns table (lesson_id uuid, outcome text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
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
  where booking_id = p_booking_id and lesson_id is null and status in ('pending', 'failed')
  returning id into v_payment_id;

  for v_lesson in
    select * from public.lessons where booking_id = p_booking_id and status in ('held', 'expired', 'confirmed', 'completed', 'paid_out')
      and (payment_id is null or payment_id in (select id from public.payments where booking_id = p_booking_id and lesson_id is null))
    order by starts_at for update
  loop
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

  -- pakiet opłacony = ważny, nawet gdy termin pierwszej lekcji zajęto w międzyczasie
  if v_confirmed > 0 or (v_booking.type = 'package' and v_payment_id is not null) then
    update public.bookings
    set status = 'confirmed',
        stripe_payment_method_id = case when series_payment = 'weekly' then coalesce(p_payment_method_id, stripe_payment_method_id) else stripe_payment_method_id end
    where id = p_booking_id and status in ('pending', 'expired');
    -- pakiet ważny od chwili zapłaty
    update public.package_purchases
    set valid_until = now() + make_interval(days => public.setting_int('package_validity_days', 60))
    where booking_id = p_booking_id and v_payment_id is not null;
    update public.tutor_students set first_paid_at = coalesce(first_paid_at, now())
    where tutor_id = v_booking.tutor_id and student_id = v_booking.student_id;
    update public.conversations set contact_unlocked = true
    where tutor_id = v_booking.tutor_id and parent_id = v_booking.payer_id;
  end if;

  if v_conflicts > 0 then
    if v_booking.type = 'package' then
      -- pakiet: lekcja, której terminu nie da się dać, wraca do puli (bez zwrotu pieniędzy)
      update public.package_purchases set lessons_used = greatest(0, lessons_used - v_conflicts) where booking_id = p_booking_id;
    else
      update public.payments set needs_attention = true where booking_id = p_booking_id and lesson_id is null;
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Odwołanie: lekcje z pakietu wracają do puli, lekcje serii "scheduled" bez zwrotu
-- ---------------------------------------------------------------------------

create or replace function public.cancel_lesson(
  p_lesson_id uuid,
  p_actor_id uuid,
  p_by text,
  p_outcome text,
  p_reason text default null
) returns public.lessons
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id for update;
  if not found then raise exception 'lesson_not_found' using errcode = 'P0002'; end if;
  if v_lesson.status not in ('confirmed', 'scheduled') then raise exception 'lesson_not_cancellable' using errcode = '22023'; end if;
  if v_lesson.status = 'scheduled' and p_outcome <> 'free' then raise exception 'invalid_outcome' using errcode = '22023'; end if;

  if p_by = 'student' then
    if not exists (
      select 1 from public.students s
      where s.id = v_lesson.student_id and s.parent_id = p_actor_id
    ) then
      raise exception 'not_lesson_payer' using errcode = '42501';
    end if;
    if v_lesson.starts_at <= now() then raise exception 'lesson_started' using errcode = '22023'; end if;
    if p_outcome not in ('refund', 'free', 'late_cancel') then raise exception 'invalid_outcome' using errcode = '22023'; end if;
  elsif p_by = 'tutor' then
    if v_lesson.tutor_id <> p_actor_id then raise exception 'not_lesson_tutor' using errcode = '42501'; end if;
    if p_outcome not in ('refund', 'free') then raise exception 'invalid_outcome' using errcode = '22023'; end if;
  else
    raise exception 'invalid_actor' using errcode = '22023';
  end if;

  if p_outcome = 'late_cancel' then
    v_lesson := public.transition_lesson(p_lesson_id, 'completed', p_actor_id, coalesce(p_reason, 'late_cancel'), 'late_cancel');
    update public.lessons set cancelled_at = now(), cancelled_by = p_actor_id where id = p_lesson_id
    returning * into v_lesson;
  else
    v_lesson := public.transition_lesson(
      p_lesson_id, 'cancelled', p_actor_id,
      coalesce(p_reason, case when p_by = 'tutor' then 'tutor_cancelled' else 'student_cancelled' end)
    );
    -- lekcja z pakietu wraca do puli zamiast zwrotu pieniędzy (SPEC: "lub lekcja wraca do pakietu")
    if v_lesson.package_purchase_id is not null then
      update public.package_purchases set lessons_used = greatest(0, lessons_used - 1) where id = v_lesson.package_purchase_id;
    end if;
  end if;

  if p_by = 'tutor' then
    update public.tutors set cancellation_count = cancellation_count + 1 where id = v_lesson.tutor_id;
  end if;

  update public.bookings b set status = 'cancelled'
  where b.id = v_lesson.booking_id
    and b.type <> 'package'
    and not exists (
      select 1 from public.lessons l
      where l.booking_id = b.id and l.status not in ('cancelled', 'expired')
    );

  return v_lesson;
end;
$$;

-- ---------------------------------------------------------------------------
-- Uprawnienia i harmonogram
-- ---------------------------------------------------------------------------

grant execute on function
  public.compute_platform_fee(integer, public.tutor_plan, public.student_source),
  public.package_lesson_price(uuid),
  public.create_package_hold(uuid, uuid, uuid, smallint, timestamptz, smallint, public.lesson_mode, text, text, integer, integer),
  public.book_from_package(uuid, uuid, timestamptz, public.lesson_mode, text),
  public.packages_to_expire(),
  public.record_package_expiry(uuid, integer, text),
  public.create_series_hold(uuid, uuid, uuid, timestamptz[], smallint, public.lesson_mode, text, text, public.series_payment, integer, integer),
  public.create_lesson_payment(uuid),
  public.confirm_lesson_payment(uuid, text, text, text, integer, text),
  public.fail_lesson_payment(uuid),
  public.scheduled_lessons_due(integer),
  public.expire_unpaid_scheduled(),
  public.confirm_booking_payment(uuid, text, text, text, text, integer, text)
to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('korki-expire-unpaid-series', '*/15 * * * *', 'select public.expire_unpaid_scheduled()');
  end if;
end;
$$;
