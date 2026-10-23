-- Korkuj M3: dane do liczenia wolnych terminów i eksport kalendarza (iCal).

-- ---------------------------------------------------------------------------
-- Wejście algorytmu wolnych slotów (src/lib/slots.ts)
-- ---------------------------------------------------------------------------

-- Zwraca ustawienia, grafik, wyjątki i zajęte przedziały — bez danych uczniów.
-- security definer, bo grafik i lekcje są prywatne; wolne terminy aktywnego
-- korepetytora i tak są publiczne. Właściciel widzi też swój nieaktywny profil.
create function public.slot_inputs(p_tutor_id uuid, p_from timestamptz, p_to timestamptz)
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
        and l.status in ('held', 'scheduled', 'confirmed')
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

grant execute on function public.slot_inputs(uuid, timestamptz, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Eksport kalendarza (iCal) — prywatny adres z tokenem
-- ---------------------------------------------------------------------------

alter table public.tutors add column ical_token uuid not null default gen_random_uuid();
create unique index tutors_ical_token_idx on public.tutors (ical_token);

-- Wyjątki: jeden wpis "cały dzień zablokowany" na dzień (urlop wielodniowy = wiele wierszy)
create unique index availability_exceptions_full_day_idx
  on public.availability_exceptions (tutor_id, date)
  where type = 'blocked' and start_time is null;
