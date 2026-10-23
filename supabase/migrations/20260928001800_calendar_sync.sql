-- Kalendarz w obie strony.
--  1. Korepetytor podpina prywatny link iCal swojego kalendarza (Google, Apple, Outlook). Serwer co 15 minut
--     pobiera z niego WYŁĄCZNIE przedziały zajętości (bez tytułów i opisów) i wolne terminy je omijają.
--  2. Płacący (rodzic, uczeń 18+) dostaje własny prywatny link iCal z lekcjami wszystkich swoich uczniów.

create table public.tutor_external_calendars (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  label text not null default '' check (char_length(label) <= 60),
  -- prywatny adres kalendarza działa jak hasło: widzi go tylko właściciel (RLS)
  url text not null check (url ~ '^https://' and char_length(url) <= 2000),
  last_synced_at timestamptz,
  last_error text check (char_length(last_error) <= 300),
  busy_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (tutor_id, url)
);

create table public.external_busy (
  id bigint generated always as identity primary key,
  calendar_id uuid not null references public.tutor_external_calendars (id) on delete cascade,
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at > starts_at)
);

create index external_busy_tutor_idx on public.external_busy (tutor_id, starts_at);

alter table public.tutor_external_calendars enable row level security;
alter table public.external_busy enable row level security;
grant select on public.tutor_external_calendars, public.external_busy to authenticated;
create policy tutor_external_calendars_select on public.tutor_external_calendars for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_admin());
create policy external_busy_select on public.external_busy for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_admin());

-- Zapis wyniku synchronizacji jednego kalendarza. Błąd pobierania zostawia ostatnie znane zajętości.
create function public.replace_external_busy(p_calendar_id uuid, p_busy jsonb, p_error text default null) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tutor uuid;
  v_count integer := 0;
begin
  select tutor_id into v_tutor from public.tutor_external_calendars where id = p_calendar_id for update;
  if not found then raise exception 'calendar_not_found' using errcode = 'P0002'; end if;

  if p_error is not null then
    update public.tutor_external_calendars set last_error = left(p_error, 300) where id = p_calendar_id;
    return 0;
  end if;

  delete from public.external_busy where calendar_id = p_calendar_id;
  insert into public.external_busy (calendar_id, tutor_id, starts_at, ends_at)
  select p_calendar_id, v_tutor, x.s, x.e
  from jsonb_to_recordset(coalesce(p_busy, '[]'::jsonb)) as x(s timestamptz, e timestamptz)
  where x.e > x.s
  limit 5000;
  get diagnostics v_count = row_count;

  update public.tutor_external_calendars
  set last_synced_at = now(), last_error = null, busy_count = v_count
  where id = p_calendar_id;
  return v_count;
end;
$$;

-- Wolne terminy: zajęte = lekcje + zajętości z podpiętych kalendarzy (same przedziały czasu).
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
        'start', to_char(b.s at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'end', to_char(b.e at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      ) order by b.s)
      from (
        select l.starts_at as s, l.ends_at as e
        from public.lessons l
        where l.tutor_id = t.id
          and (l.status in ('scheduled', 'confirmed') or (l.status = 'held' and l.hold_expires_at > now()))
          and l.starts_at < p_to + interval '1 day'
          and l.ends_at > p_from - interval '1 day'
        union all
        select x.starts_at, x.ends_at
        from public.external_busy x
        where x.tutor_id = t.id
          and x.starts_at < p_to + interval '1 day'
          and x.ends_at > p_from - interval '1 day'
      ) b
    ), '[]'::jsonb)
  )
  from public.tutors t
  where t.id = p_tutor_id
    and (t.status = 'active' or t.id = (select auth.uid()))
    and p_to > p_from
    and p_to - p_from <= interval '62 days';
$$;

-- Prywatny link kalendarza dla płacącego (jak tutors.ical_token u korepetytora).
alter table public.profiles add column ical_token uuid not null default gen_random_uuid();
create unique index profiles_ical_token_idx on public.profiles (ical_token);

grant execute on function public.replace_external_busy(uuid, jsonb, text) to service_role;
