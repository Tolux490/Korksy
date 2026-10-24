-- Wyszukiwarka: szukanie po tekście (imię, opis, wykształcenie, doświadczenie, przedmioty) — nowy parametr p_query.
-- Reszta funkcji bez zmian (20260928000600_m2_profiles_search.sql).

drop function public.search_tutors(text, public.student_level, public.lesson_mode, text, text, double precision,
  double precision, double precision, integer, smallint[], text[], numeric, boolean, boolean, text, integer, integer);

create function public.search_tutors(
  p_subject text default null,
  p_level public.student_level default null,
  p_mode public.lesson_mode default null,
  p_city text default null,
  p_district text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km double precision default null,
  p_price_max integer default null,
  p_weekdays smallint[] default null,
  p_day_parts text[] default null,
  p_min_rating numeric default null,
  p_verified boolean default false,
  p_trial boolean default false,
  p_sort text default 'relevance',
  p_limit integer default 20,
  p_offset integer default 0,
  p_query text default null
)
returns table (
  id uuid,
  slug text,
  display_name text,
  photo_url text,
  city text,
  district text,
  subjects text[],
  price_from integer,
  modes public.lesson_mode[],
  rating_avg numeric,
  rating_count integer,
  is_verified boolean,
  is_super boolean,
  plan public.tutor_plan,
  trial_price_pct smallint,
  distance_km double precision,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select coalesce((select (value)::boolean from public.settings where key = 'search_requires_payouts'), true)
      as requires_payouts
  ),
  matching as (
    select
      t.*,
      o.subjects,
      o.price_from,
      o.modes,
      case when p_lat is not null and t.lat is not null
        then public.distance_km(p_lat, p_lng, t.lat, t.lng) end as dist
    from public.tutors t
    cross join params
    cross join lateral (
      select
        array_agg(distinct s.name order by s.name) as subjects,
        min(public.offering_price_60(o)) as price_from,
        array_agg(distinct m order by m) as modes
      from public.tutor_offerings o
      join public.subjects s on s.id = o.subject_id
      cross join lateral unnest(o.modes) as m
      where o.tutor_id = t.id
        and (p_subject is null or s.slug = p_subject)
        and (p_level is null or p_level = any (o.levels))
        and (p_mode is null or p_mode = any (o.modes))
        and (p_price_max is null or public.offering_price_60(o) <= p_price_max)
    ) o
    where t.status = 'active'
      and not t.vacation_mode
      and (t.payouts_enabled or not params.requires_payouts)
      and o.price_from is not null
      -- szukanie po tekście: każde słowo musi wystąpić w imieniu, opisie, wykształceniu albo przedmiotach
      and (
        nullif(btrim(p_query), '') is null
        or not exists (
          select 1
          from unnest(string_to_array(lower(btrim(p_query)), ' ')) as w (word)
          where w.word <> ''
            and position(w.word in lower(concat_ws(' ', t.display_name, t.bio, t.education, t.experience, array_to_string(o.subjects, ' ')))) = 0
        )
      )
      and (p_city is null or public.slugify(t.city) = p_city)
      and (p_district is null or public.slugify(t.district) = p_district)
      and (p_min_rating is null or t.rating_avg >= p_min_rating)
      and (not p_verified or t.is_verified)
      and (not p_trial or t.trial_price_pct is not null)
      and (
        p_radius_km is null or p_lat is null
        or (t.lat is not null and public.distance_km(p_lat, p_lng, t.lat, t.lng) <= p_radius_km)
      )
      and (
        (p_weekdays is null and p_day_parts is null)
        or exists (
          select 1
          from public.availability_rules r
          where r.tutor_id = t.id
            and (p_weekdays is null or r.weekday = any (p_weekdays))
            and (
              p_day_parts is null
              or exists (
                select 1
                from unnest(p_day_parts) as part
                cross join lateral public.day_part_range(part) as dp
                where r.start_time < dp.part_end and r.end_time > dp.part_start
              )
            )
        )
      )
  )
  select
    m.id, m.slug, m.display_name, m.photo_url, m.city, m.district,
    m.subjects, m.price_from, m.modes, m.rating_avg, m.rating_count,
    m.is_verified, m.is_super, m.plan, m.trial_price_pct, m.dist,
    count(*) over () as total_count
  from matching m
  order by
    case when p_sort = 'price' then m.price_from end asc nulls last,
    case when p_sort = 'rating' then m.rating_avg end desc nulls last,
    case when p_sort = 'rating' then m.rating_count end desc,
    case when p_sort = 'distance' then m.dist end asc nulls last,
    m.rank_score desc,
    m.rating_avg desc nulls last,
    m.rating_count desc,
    m.id
  limit least(greatest(p_limit, 1), 50)
  offset greatest(p_offset, 0);
$$;

grant execute on function
  public.search_tutors(text, public.student_level, public.lesson_mode, text, text, double precision,
    double precision, double precision, integer, smallint[], text[], numeric, boolean, boolean, text,
    integer, integer, text)
to anon, authenticated;
