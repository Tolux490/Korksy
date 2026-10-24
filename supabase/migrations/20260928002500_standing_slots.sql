-- Stały termin: korepetytor proponuje uczniowi stałą godzinę co tydzień (np. wtorki 17:00), rodzic potwierdza
-- i płaci pierwszą lekcję. Pod spodem to seria co tydzień z płatnością co tydzień (bookings.type = series,
-- series_payment = weekly): pobranie z zapisanej karty 72 h przed albo link Opłać, brak płatności 24 h przed
-- zwalnia termin (istniejące scheduled_lessons_due / expire_unpaid_scheduled). Nowe tygodnie dokłada co noc
-- extend_standing_slots() na 4 tygodnie naprzód. Prowizja jak zwykle (źródło ucznia się nie zmienia).

create type public.standing_status as enum ('proposed', 'active', 'ended');

create table public.standing_slots (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  payer_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  offering_id uuid not null references public.tutor_offerings (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  start_time time not null,
  duration_min smallint not null check (duration_min in (45, 60, 90)),
  mode public.lesson_mode not null,
  address text check (char_length(address) <= 200),
  note text check (char_length(note) <= 500),
  first_date date not null,
  status public.standing_status not null default 'proposed',
  -- wybór rodzica przy potwierdzeniu: true = karta pobierana 72 h przed, false = płaci sam (np. BLIK) do 24 h przed
  auto_charge boolean,
  booking_id uuid references public.bookings (id) on delete set null,
  -- do tej daty (włącznie) lekcje są już utworzone; kolejne dokłada extend_standing_slot
  generated_until date,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz
);

create index standing_slots_tutor_idx on public.standing_slots (tutor_id) where status <> 'ended';
create index standing_slots_payer_idx on public.standing_slots (payer_id) where status <> 'ended';
create unique index standing_slots_booking_idx on public.standing_slots (booking_id) where booking_id is not null;
create trigger set_updated_at before update on public.standing_slots for each row execute function public.set_updated_at();

alter table public.standing_slots enable row level security;
grant select on public.standing_slots to authenticated;
create policy standing_slots_select_party on public.standing_slots for select to authenticated
  using (tutor_id = auth.uid() or payer_id = auth.uid());

-- "wtorki 17:00" do powiadomień
create function public.standing_label(p_weekday smallint, p_time time) returns text
language sql
immutable
set search_path = ''
as $$
  select (array['poniedziałki', 'wtorki', 'środy', 'czwartki', 'piątki', 'soboty', 'niedziele'])[p_weekday]
    || ' ' || to_char(p_time, 'HH24:MI');
$$;

create function public.notify_standing(p_slot public.standing_slots, p_to uuid, p_type text) returns void
language sql
security definer
set search_path = ''
as $$
  select public.enqueue_notification(
    p_to, p_type,
    jsonb_build_object(
      'standing_id', p_slot.id,
      'when', public.standing_label(p_slot.weekday, p_slot.start_time),
      'tutor_name', (select display_name from public.tutors where id = p_slot.tutor_id),
      'student_name', (select first_name from public.students where id = p_slot.student_id)
    ),
    p_type || ':' || p_slot.id || ':' || date_trunc('minute', now())
  );
$$;

-- Korepetytor proponuje stały termin uczniowi, z którym już pracuje (rodzic dostaje powiadomienie).
create function public.propose_standing_slot(
  p_tutor_id uuid, p_student_id uuid, p_offering_id uuid, p_weekday smallint, p_start_time time,
  p_duration_min smallint, p_mode public.lesson_mode, p_address text, p_first_date date, p_note text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offering public.tutor_offerings;
  v_payer uuid;
  v_slot public.standing_slots;
begin
  select * into v_offering from public.tutor_offerings where id = p_offering_id and tutor_id = p_tutor_id;
  if not found then raise exception 'offering_not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.tutors where id = p_tutor_id and status = 'active') then
    raise exception 'tutor_not_bookable' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tutor_students where tutor_id = p_tutor_id and student_id = p_student_id) then
    raise exception 'student_not_linked' using errcode = '42501';
  end if;
  select parent_id into v_payer from public.students where id = p_student_id;
  if v_payer is null then raise exception 'student_not_found' using errcode = 'P0002'; end if;
  if not (p_mode = any (v_offering.modes)) then raise exception 'mode_not_offered' using errcode = '22023'; end if;
  if (case p_duration_min when 45 then v_offering.price_45 when 60 then v_offering.price_60 when 90 then v_offering.price_90 end) is null then
    raise exception 'duration_not_offered' using errcode = '22023';
  end if;
  if extract(isodow from p_first_date)::smallint <> p_weekday then raise exception 'weekday_mismatch' using errcode = '22023'; end if;
  if p_first_date <= (now() at time zone 'Europe/Warsaw')::date then raise exception 'start_in_past' using errcode = '22023'; end if;
  if p_mode = 'at_student' and nullif(trim(p_address), '') is null then raise exception 'address_required' using errcode = '22023'; end if;
  if exists (
    select 1 from public.standing_slots
    where tutor_id = p_tutor_id and student_id = p_student_id and weekday = p_weekday and start_time = p_start_time and status <> 'ended'
  ) then
    raise exception 'standing_duplicate' using errcode = '23505';
  end if;

  insert into public.standing_slots (tutor_id, payer_id, student_id, offering_id, weekday, start_time, duration_min, mode,
                                     address, note, first_date, created_by)
  values (p_tutor_id, v_payer, p_student_id, p_offering_id, p_weekday, p_start_time, p_duration_min, p_mode,
          case when p_mode = 'at_student' then nullif(trim(p_address), '') end, nullif(trim(p_note), ''), p_first_date, p_tutor_id)
  returning * into v_slot;
  perform public.notify_standing(v_slot, v_payer, 'standing_proposed');
  return v_slot.id;
end;
$$;

-- Po potwierdzeniu przez rodzica: seria (create_series_hold) zostaje podpięta pod stały termin.
create function public.attach_standing_booking(p_slot_id uuid, p_payer_id uuid, p_booking_id uuid, p_auto_charge boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slot public.standing_slots;
  v_last timestamptz;
begin
  select * into v_slot from public.standing_slots where id = p_slot_id for update;
  if not found or v_slot.payer_id <> p_payer_id or v_slot.status <> 'proposed' then
    raise exception 'standing_not_available' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.bookings
    where id = p_booking_id and payer_id = p_payer_id and tutor_id = v_slot.tutor_id and student_id = v_slot.student_id and type = 'series'
  ) then
    raise exception 'booking_mismatch' using errcode = '42501';
  end if;
  select max(starts_at) into v_last from public.lessons where booking_id = p_booking_id;
  update public.standing_slots
  set booking_id = p_booking_id, auto_charge = p_auto_charge, status = 'active',
      generated_until = (v_last at time zone 'Europe/Warsaw')::date
  where id = p_slot_id;
end;
$$;

-- Dokłada lekcje stałego terminu do 4 tygodni naprzód (zajęte tygodnie i urlopy korepetytora pomija).
create function public.extend_standing_slot(p_slot_id uuid) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slot public.standing_slots;
  v_booking public.bookings;
  v_offering public.tutor_offerings;
  v_tutor public.tutors;
  v_source public.student_source;
  v_today date := (now() at time zone 'Europe/Warsaw')::date;
  v_horizon date := (now() at time zone 'Europe/Warsaw')::date + 28;
  v_date date;
  v_start timestamptz;
  v_end timestamptz;
  v_price integer;
  v_fee integer;
  v_count integer := 0;
begin
  select * into v_slot from public.standing_slots where id = p_slot_id for update;
  if not found or v_slot.status <> 'active' or v_slot.booking_id is null then return 0; end if;
  select * into v_booking from public.bookings where id = v_slot.booking_id;

  -- pierwsza płatność się nie udała (rodzic zamknął płatność): propozycja wraca do potwierdzenia
  if v_booking.status in ('expired', 'cancelled') then
    update public.standing_slots set status = 'proposed', booking_id = null, generated_until = null, auto_charge = null
    where id = p_slot_id;
    return 0;
  end if;
  if v_booking.status <> 'confirmed' then return 0; end if;

  select * into v_offering from public.tutor_offerings where id = v_slot.offering_id;
  select * into v_tutor from public.tutors where id = v_slot.tutor_id;
  if v_tutor.status <> 'active' then return 0; end if;
  v_price := case v_slot.duration_min when 45 then v_offering.price_45 when 60 then v_offering.price_60 when 90 then v_offering.price_90 end;
  if v_price is null then return 0; end if;
  select source into v_source from public.tutor_students where tutor_id = v_slot.tutor_id and student_id = v_slot.student_id;
  v_fee := public.compute_platform_fee(v_price, v_tutor.plan, coalesce(v_source, 'marketplace'), v_tutor.intro_started_at);

  v_date := greatest(coalesce(v_slot.generated_until, v_slot.first_date - 1) + 1, v_slot.first_date, v_today + 1);
  v_date := v_date + ((v_slot.weekday - extract(isodow from v_date)::int + 7) % 7);

  while v_date <= v_horizon loop
    v_start := (v_date + v_slot.start_time) at time zone 'Europe/Warsaw';
    v_end := v_start + make_interval(mins => v_slot.duration_min);
    if not exists (
      select 1 from public.lessons l
      where l.tutor_id = v_slot.tutor_id and l.status in ('held', 'scheduled', 'confirmed')
        and l.starts_at < v_end and l.ends_at > v_start
    ) and not exists (
      select 1 from public.availability_exceptions e
      where e.tutor_id = v_slot.tutor_id and e.date = v_date and e.type = 'blocked'
        and (e.start_time is null or (e.start_time < (v_slot.start_time + make_interval(mins => v_slot.duration_min)) and e.end_time > v_slot.start_time))
    ) then
      insert into public.lessons (booking_id, tutor_id, student_id, starts_at, ends_at, mode, address, status, price, platform_fee, tutor_net)
      values (v_slot.booking_id, v_slot.tutor_id, v_slot.student_id, v_start, v_end, v_slot.mode, v_slot.address, 'scheduled',
              v_price, v_fee, v_price - v_fee);
      v_count := v_count + 1;
    end if;
    v_date := v_date + 7;
  end loop;

  update public.standing_slots set generated_until = greatest(coalesce(generated_until, v_date - 7), v_date - 7) where id = p_slot_id;
  if v_count > 0 then
    update public.bookings set series_weeks = coalesce(series_weeks, 0) + v_count, total_amount = total_amount + v_price * v_count
    where id = v_slot.booking_id;
  end if;
  return v_count;
end;
$$;

create function public.extend_standing_slots() returns integer
language sql
security definer
set search_path = ''
as $$
  select coalesce(sum(public.extend_standing_slot(id)), 0)::integer from public.standing_slots where status = 'active';
$$;

-- Odwołanie nieopłaconych (scheduled) lekcji stałego terminu od daty, bez osobnych powiadomień o każdej.
create function public.cancel_standing_lessons(p_slot public.standing_slots, p_actor uuid, p_from timestamptz) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  if p_slot.booking_id is null then return 0; end if;
  for v_id in
    select id from public.lessons where booking_id = p_slot.booking_id and status = 'scheduled' and starts_at >= p_from for update
  loop
    perform public.transition_lesson(v_id, 'cancelled', p_actor, 'standing_bulk');
    update public.payments set status = 'failed' where lesson_id = v_id and status = 'pending';
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Zmiana dnia / godziny od wybranego dnia (korepetytor albo rodzic). Nieopłacone lekcje od tego dnia znikają
-- i powstają w nowym terminie; opłacone zostają (można je przenieść osobno). Druga strona dostaje powiadomienie.
create function public.update_standing_slot(p_slot_id uuid, p_actor uuid, p_weekday smallint, p_start_time time, p_from date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slot public.standing_slots;
  v_from date;
begin
  select * into v_slot from public.standing_slots where id = p_slot_id for update;
  if not found or p_actor not in (v_slot.tutor_id, v_slot.payer_id) or v_slot.status = 'ended' then
    raise exception 'standing_not_available' using errcode = '42501';
  end if;
  if p_from <= (now() at time zone 'Europe/Warsaw')::date then raise exception 'start_in_past' using errcode = '22023'; end if;
  v_from := p_from + ((p_weekday - extract(isodow from p_from)::int + 7) % 7);

  if v_slot.status = 'active' then
    perform public.cancel_standing_lessons(v_slot, p_actor, (p_from::timestamp at time zone 'Europe/Warsaw'));
    update public.standing_slots
    set weekday = p_weekday, start_time = p_start_time, first_date = greatest(first_date, v_from), generated_until = p_from - 1
    where id = p_slot_id;
    perform public.extend_standing_slot(p_slot_id);
  else
    update public.standing_slots set weekday = p_weekday, start_time = p_start_time, first_date = v_from where id = p_slot_id;
  end if;

  select * into v_slot from public.standing_slots where id = p_slot_id;
  perform public.notify_standing(v_slot, case when p_actor = v_slot.tutor_id then v_slot.payer_id else v_slot.tutor_id end, 'standing_changed');
end;
$$;

-- Opuszczenie jednego tygodnia (nieopłacona lekcja stałego terminu); powiadomienie jak przy odwołaniu lekcji.
create function public.skip_standing_lesson(p_lesson_id uuid, p_actor uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
begin
  select l.* into v_lesson from public.lessons l
  join public.standing_slots s on s.booking_id = l.booking_id
  where l.id = p_lesson_id and p_actor in (s.tutor_id, s.payer_id)
  for update of l;
  if not found then raise exception 'lesson_not_found' using errcode = 'P0002'; end if;
  if v_lesson.status <> 'scheduled' then raise exception 'lesson_not_skippable' using errcode = '22023'; end if;
  perform public.transition_lesson(p_lesson_id, 'cancelled', p_actor, 'standing_skipped');
  update public.payments set status = 'failed' where lesson_id = p_lesson_id and status = 'pending';
end;
$$;

-- Koniec stałego terminu (albo odrzucenie / wycofanie propozycji). Opłacone lekcje zostają.
create function public.end_standing_slot(p_slot_id uuid, p_actor uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slot public.standing_slots;
begin
  select * into v_slot from public.standing_slots where id = p_slot_id for update;
  if not found or p_actor not in (v_slot.tutor_id, v_slot.payer_id) or v_slot.status = 'ended' then
    raise exception 'standing_not_available' using errcode = '42501';
  end if;
  perform public.cancel_standing_lessons(v_slot, p_actor, now());
  update public.standing_slots set status = 'ended', ended_at = now() where id = p_slot_id;
  perform public.notify_standing(v_slot, case when p_actor = v_slot.tutor_id then v_slot.payer_id else v_slot.tutor_id end, 'standing_ended');
end;
$$;

create or replace function public.notify_on_lesson_event() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
  v_payer uuid;
  v_payload jsonb;
begin
  select * into v_lesson from public.lessons where id = new.lesson_id;
  select b.payer_id into v_payer from public.bookings b where b.id = v_lesson.booking_id;
  v_payload := jsonb_build_object('lesson_id', v_lesson.id, 'starts_at', v_lesson.starts_at, 'reason', new.reason);

  if new.to_status = 'confirmed' and new.from_status is distinct from 'confirmed' then
    -- jedna wiadomość na rezerwację (seria z góry = wiele lekcji naraz)
    perform public.enqueue_notification(v_payer, 'booking_confirmed', v_payload || jsonb_build_object('booking_id', v_lesson.booking_id),
      'confirmed:' || v_lesson.booking_id || ':' || date_trunc('minute', now()));
    perform public.enqueue_notification(v_lesson.tutor_id, 'booking_confirmed_tutor', v_payload || jsonb_build_object('booking_id', v_lesson.booking_id),
      'confirmed:' || v_lesson.booking_id || ':' || date_trunc('minute', now()));
  -- zbiorcze odwołanie przy zmianie / końcu stałego terminu: jedno powiadomienie standing_* zamiast wielu
  elsif new.to_status = 'cancelled' and new.reason = 'standing_bulk' then
    null;
  elsif new.to_status = 'cancelled' then
    perform public.enqueue_notification(
      case when new.actor_id = v_lesson.tutor_id then v_payer else v_lesson.tutor_id end,
      'lesson_cancelled', v_payload, 'cancelled:' || v_lesson.id);
  elsif new.reason = 'rescheduled' then
    perform public.enqueue_notification(v_payer, 'lesson_rescheduled', v_payload, 'rescheduled:' || new.id);
  elsif new.to_status = 'completed' and v_lesson.completion_reason = 'late_cancel' then
    perform public.enqueue_notification(v_lesson.tutor_id, 'lesson_late_cancelled', v_payload, 'late_cancel:' || v_lesson.id);
  elsif new.to_status = 'paid_out' and coalesce(v_lesson.tutor_net, 0) > 0 then
    perform public.enqueue_notification(v_lesson.tutor_id, 'payout_sent',
      v_payload || jsonb_build_object('amount', v_lesson.tutor_net), 'payout:' || v_lesson.id);
  elsif new.to_status = 'disputed' then
    perform public.enqueue_notification(p.id, 'dispute_opened', v_payload, 'dispute:' || v_lesson.id)
    from public.profiles p where p.role = 'admin';
  end if;
  return new;
end;
$$;

grant execute on function
  public.propose_standing_slot(uuid, uuid, uuid, smallint, time, smallint, public.lesson_mode, text, date, text),
  public.attach_standing_booking(uuid, uuid, uuid, boolean),
  public.extend_standing_slot(uuid),
  public.extend_standing_slots(),
  public.update_standing_slot(uuid, uuid, smallint, time, date),
  public.skip_standing_lesson(uuid, uuid),
  public.end_standing_slot(uuid, uuid)
to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('korki-extend-standing', '20 2 * * *', 'select public.extend_standing_slots()');
  end if;
end;
$$;
