-- Korkuj M2: profile korepetytorów, wyszukiwarka, zdjęcia, ochrona przed danymi kontaktowymi.

-- ---------------------------------------------------------------------------
-- Przedmioty: forma do nagłówków SEO ("Korepetycje z matematyki")
-- ---------------------------------------------------------------------------

alter table public.subjects add column name_genitive text;

update public.subjects s
set name_genitive = v.genitive
from (values
  ('matematyka', 'matematyki'),
  ('fizyka', 'fizyki'),
  ('chemia', 'chemii'),
  ('biologia', 'biologii'),
  ('polski', 'języka polskiego'),
  ('angielski', 'języka angielskiego'),
  ('niemiecki', 'języka niemieckiego'),
  ('hiszpanski', 'języka hiszpańskiego'),
  ('informatyka', 'informatyki'),
  ('historia', 'historii'),
  ('geografia', 'geografii')
) as v (slug, genitive)
where s.slug = v.slug;

alter table public.subjects alter column name_genitive set not null;

-- ---------------------------------------------------------------------------
-- Konfiguracja
-- ---------------------------------------------------------------------------

insert into public.settings (key, value, description) values
  ('search_requires_payouts', 'false',
   'Czy w wyszukiwarce pokazywać tylko korepetytorów z podłączonymi wypłatami (SPEC). Wyłączone do etapu M4 (Stripe).');

-- ---------------------------------------------------------------------------
-- Dane kontaktowe w treściach publicznych (SPEC.md "Ochrona przed omijaniem platformy")
-- Lustrzana implementacja w src/lib/contact-info.ts — obie testowane na wspólnych
-- przypadkach z tests/fixtures/contact-info.json.
-- ---------------------------------------------------------------------------

create function public.find_contact_info(p_text text) returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_match text[];
begin
  if p_text is null or p_text = '' then
    return null;
  end if;

  if p_text ~* '[a-z0-9._%+-]+\s*(@|\(at\)|\[at\]|\smałpa\s)\s*[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}' then
    return 'email';
  end if;

  if p_text ~* '(https?://|www\.)' or p_text ~* '\m[a-z0-9-]+\.(pl|com|net|org|eu|io|me|info|biz)\M' then
    return 'link';
  end if;

  if p_text ~* '\m(whats\s?app|telegram|messenger|snapchat|insta|instagram|facebook|fb)\M'
     or p_text ~* '\mnapisz\s+na\M' then
    return 'keyword';
  end if;

  for v_match in select regexp_matches(p_text, '(?:\+|00)?[0-9][0-9 ().-]{7,}[0-9]', 'g') loop
    if length(regexp_replace(v_match[1], '[^0-9]', '', 'g')) >= 9 then
      return 'phone';
    end if;
  end loop;

  return null;
end;
$$;

grant execute on function public.find_contact_info(text) to service_role;

alter table public.tutors
  add constraint tutors_bio_no_contact check (public.find_contact_info(bio) is null),
  add constraint tutors_education_no_contact check (public.find_contact_info(education) is null),
  add constraint tutors_experience_no_contact check (public.find_contact_info(experience) is null);

-- Wideo tylko z YouTube (SPEC: "link YouTube")
alter table public.tutors drop constraint tutors_video_url_check;
alter table public.tutors add constraint tutors_video_url_check check (
  video_url ~ '^https://(www\.|m\.)?(youtube\.com/(watch\?v=|shorts/)|youtu\.be/)[A-Za-z0-9_-]{11}'
);

-- Zdjęcie tylko z naszego bucketu i z folderu właściciela (bez zewnętrznych obrazków)
alter table public.tutors add constraint tutors_photo_url_check check (
  photo_url is null or strpos(photo_url, '/storage/v1/object/public/tutor-photos/' || id::text || '/') > 0
);

-- ---------------------------------------------------------------------------
-- Zdjęcia korepetytorów (publiczny bucket, zapis tylko do własnego folderu)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tutor-photos', 'tutor-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy tutor_photos_select_own on storage.objects for select to authenticated
  using (bucket_id = 'tutor-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy tutor_photos_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'tutor-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.current_user_role() = 'tutor'
  );
create policy tutor_photos_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'tutor-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Wyszukiwarka
-- ---------------------------------------------------------------------------

-- Cena przeliczona na 60 min (do filtra "cena za 60 min" i "cena od").
create function public.offering_price_60(p_offering public.tutor_offerings) returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_offering.price_60,
    round(p_offering.price_45 * 60.0 / 45)::integer,
    round(p_offering.price_90 * 60.0 / 90)::integer
  );
$$;

create function public.distance_km(
  p_lat1 double precision, p_lng1 double precision,
  p_lat2 double precision, p_lng2 double precision
) returns double precision
language sql
immutable
set search_path = ''
as $$
  select 6371 * 2 * asin(sqrt(
    power(sin(radians(p_lat2 - p_lat1) / 2), 2)
    + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2)
  ));
$$;

-- Pory dnia z filtra (czas polski): rano 6–12, po południu 12–17, wieczór 17–22.
create function public.day_part_range(p_part text, out part_start time, out part_end time)
language sql
immutable
set search_path = ''
as $$
  select case p_part when 'rano' then '06:00'::time when 'popoludnie' then '12:00'::time else '17:00'::time end,
         case p_part when 'rano' then '12:00'::time when 'popoludnie' then '17:00'::time else '22:00'::time end;
$$;

-- Zwraca wyłącznie dane publiczne aktywnych korepetytorów (security definer, bo
-- czyta prywatny grafik tylko po to, by filtrować po dniach i porach).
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
  p_offset integer default 0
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

-- Ogólna dostępność na profilu publicznym (dni i pory, bez dokładnych godzin;
-- konkretne wolne sloty liczy serwer od etapu M3).
create function public.tutor_availability_summary(p_tutor_id uuid)
returns table (weekday smallint, rano boolean, popoludnie boolean, wieczor boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.weekday,
    bool_or(r.start_time < '12:00' and r.end_time > '06:00') as rano,
    bool_or(r.start_time < '17:00' and r.end_time > '12:00') as popoludnie,
    bool_or(r.start_time < '22:00' and r.end_time > '17:00') as wieczor
  from public.availability_rules r
  join public.tutors t on t.id = r.tutor_id
  where r.tutor_id = p_tutor_id
    and (t.status = 'active' or t.id = (select auth.uid()))
  group by r.weekday
  order by r.weekday;
$$;

grant execute on function
  public.search_tutors(text, public.student_level, public.lesson_mode, text, text, double precision,
    double precision, double precision, integer, smallint[], text[], numeric, boolean, boolean, text,
    integer, integer),
  public.tutor_availability_summary(uuid),
  public.offering_price_60(public.tutor_offerings),
  public.distance_km(double precision, double precision, double precision, double precision),
  public.day_part_range(text),
  public.slugify(text)
to anon, authenticated;

create index tutors_city_slug_idx on public.tutors (public.slugify(city), public.slugify(district)) where status = 'active';
