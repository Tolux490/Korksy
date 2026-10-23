-- Korkuj M1: funkcje pomocnicze, rejestracja użytkownika, przejścia statusów lekcji.

-- ---------------------------------------------------------------------------
-- Slugi i nazwy publiczne
-- ---------------------------------------------------------------------------

create function public.slugify(p_text text) returns text
language sql
immutable
set search_path = ''
as $$
  select trim(both '-' from regexp_replace(
    -- translate przed lower(): przy locale C lower() nie zmienia liter spoza ASCII
    lower(translate(coalesce(p_text, ''), 'ąćęłńóśźżĄĆĘŁŃÓŚŹŻäöüéè', 'acelnoszzACELNOSZZaouee')),
    '[^a-z0-9]+', '-', 'g'
  ));
$$;

-- "Anna Maria Kowalska" -> "Anna K." (SPEC.md: imię + pierwsza litera nazwiska)
create function public.public_display_name(p_full_name text) returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_parts text[] := array_remove(regexp_split_to_array(trim(coalesce(p_full_name, '')), '\s+'), '');
  v_n integer := coalesce(array_length(v_parts, 1), 0);
begin
  if v_n = 0 then
    return '';
  elsif v_n = 1 then
    return v_parts[1];
  end if;
  return v_parts[1] || ' ' || upper(left(v_parts[v_n], 1)) || '.';
end;
$$;

create function public.unique_tutor_slug(p_full_name text) returns text
language plpgsql
set search_path = ''
as $$
declare
  v_base text := left(nullif(public.slugify(public.public_display_name(p_full_name)), ''), 60);
  v_slug text;
begin
  v_base := coalesce(v_base, 'korepetytor');
  v_slug := v_base;
  while exists (select 1 from public.tutors where slug = v_slug) loop
    v_slug := v_base || '-' || substr(md5(random()::text), 1, 4);
  end loop;
  return v_slug;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rejestracja: profil + wiersz roli
-- ---------------------------------------------------------------------------

-- Rolę z user_metadata (ustawia sam użytkownik przy rejestracji) przyjmujemy tylko
-- dla ról samodzielnych. student_minor i admin tylko z app_metadata, które może
-- ustawić wyłącznie serwer (service role) — zaproszenie dziecka, seed, panel admina.
create function public.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app_role text := new.raw_app_meta_data ->> 'role';
  v_user_role text := new.raw_user_meta_data ->> 'role';
  v_full_name text := left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120);
  v_role public.user_role;
begin
  if v_app_role in ('parent', 'adult_student', 'student_minor', 'tutor', 'admin') then
    v_role := v_app_role::public.user_role;
  elsif v_user_role in ('parent', 'adult_student', 'tutor') then
    v_role := v_user_role::public.user_role;
  else
    v_role := 'parent';
  end if;

  insert into public.profiles (id, role, full_name, marketing_consent)
  values (
    new.id,
    v_role,
    v_full_name,
    coalesce(new.raw_user_meta_data ->> 'marketing_consent', '') = 'true'
  );

  if v_role = 'tutor' then
    insert into public.tutors (id, slug, display_name)
    values (new.id, public.unique_tutor_slug(v_full_name), public.public_display_name(v_full_name));
  elsif v_role = 'adult_student' then
    insert into public.students (parent_id, user_id, first_name, level)
    values (
      new.id,
      new.id,
      left(coalesce(nullif(split_part(v_full_name, ' ', 1), ''), 'Ja'), 60),
      'dorosli'
    );
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.sync_tutor_display_name() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tutors
  set display_name = public.public_display_name(new.full_name)
  where id = new.id;
  return new;
end;
$$;

create trigger sync_tutor_display_name
  after update of full_name on public.profiles
  for each row execute function public.sync_tutor_display_name();

-- ---------------------------------------------------------------------------
-- Funkcje dla polityk RLS (security definer, żeby nie wpaść w rekurencję polityk)
-- ---------------------------------------------------------------------------

create function public.current_user_role() returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid());
$$;

create function public.is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and not is_suspended
  );
$$;

create function public.is_payer_of_student(p_student_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.students where id = p_student_id and parent_id = (select auth.uid())
  );
$$;

create function public.is_student_user(p_student_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.students where id = p_student_id and user_id = (select auth.uid())
  );
$$;

create function public.tutor_has_student(p_student_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tutor_students
    where student_id = p_student_id and tutor_id = (select auth.uid())
  );
$$;

create function public.is_active_tutor(p_tutor_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.tutors where id = p_tutor_id and status = 'active');
$$;

create function public.can_view_lesson(p_lesson_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.lessons l
    join public.students s on s.id = l.student_id
    where l.id = p_lesson_id
      and (l.tutor_id = (select auth.uid())
        or s.parent_id = (select auth.uid())
        or s.user_id = (select auth.uid()))
  );
$$;

create function public.is_lesson_tutor(p_lesson_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lessons where id = p_lesson_id and tutor_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Cykl życia lekcji (SPEC.md "Reguły przejść")
-- ---------------------------------------------------------------------------

create function public.lesson_transition_allowed(
  p_from public.lesson_status,
  p_to public.lesson_status
) returns boolean
language sql
immutable
set search_path = ''
as $$
  select exists (
    select 1
    from (values
      ('held', 'confirmed'),
      ('held', 'expired'),
      ('expired', 'confirmed'),
      ('scheduled', 'confirmed'),
      ('scheduled', 'expired'),
      ('scheduled', 'cancelled'),
      ('confirmed', 'cancelled'),
      ('confirmed', 'completed'),
      ('completed', 'disputed'),
      ('completed', 'paid_out'),
      ('disputed', 'paid_out'),
      ('disputed', 'refunded'),
      ('disputed', 'cancelled')
    ) as t (from_status, to_status)
    where t.from_status = p_from::text and t.to_status = p_to::text
  );
$$;

-- Jedyne miejsce zmiany lessons.status. Blokuje wiersz, sprawdza przejście,
-- zapisuje lesson_events w tej samej transakcji. Ponowienie tego samego
-- przejścia (np. zdublowany webhook) jest no-opem.
-- p_force: ręczna zmiana przez admina, wymaga powodu (SPEC.md "Panel admina", pkt 3).
-- Przejście do statusu blokującego kalendarz może rzucić exclusion_violation (23P01),
-- gdy slot jest już zajęty — wołający decyduje wtedy o zwrocie.
create function public.transition_lesson(
  p_lesson_id uuid,
  p_to public.lesson_status,
  p_actor_id uuid,
  p_reason text default null,
  p_completion_reason public.completion_reason default null,
  p_force boolean default false
) returns public.lessons
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
  v_from public.lesson_status;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id for update;
  if not found then
    raise exception 'lesson_not_found: %', p_lesson_id using errcode = 'P0002';
  end if;

  v_from := v_lesson.status;
  if v_from = p_to then
    return v_lesson;
  end if;

  if p_force then
    if nullif(trim(coalesce(p_reason, '')), '') is null then
      raise exception 'reason_required: forced transition % -> % needs a reason', v_from, p_to
        using errcode = '22023';
    end if;
  elsif not public.lesson_transition_allowed(v_from, p_to) then
    raise exception 'invalid_transition: % -> %', v_from, p_to using errcode = '22023';
  end if;

  if p_completion_reason is not null and p_to <> 'completed' then
    raise exception 'completion_reason only allowed for completed' using errcode = '22023';
  end if;

  perform set_config('korkuj.in_transition', 'on', true);

  update public.lessons
  set status = p_to,
      completion_reason = case when p_to = 'completed' then coalesce(p_completion_reason, 'attended') else completion_reason end,
      cancelled_at = case when p_to = 'cancelled' then now() else cancelled_at end,
      cancelled_by = case when p_to = 'cancelled' then p_actor_id else cancelled_by end,
      hold_expires_at = null
  where id = p_lesson_id
  returning * into v_lesson;

  perform set_config('korkuj.in_transition', 'off', true);

  insert into public.lesson_events (lesson_id, actor_id, from_status, to_status, reason)
  values (p_lesson_id, p_actor_id, v_from, p_to, p_reason);

  return v_lesson;
end;
$$;

-- Straż: status zmienia się tylko przez transition_lesson (nawet dla service role).
create function public.guard_lesson_status() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('held', 'scheduled', 'confirmed') then
      raise exception 'lessons can only be created as held, scheduled or confirmed (got %)', new.status
        using errcode = '22023';
    end if;
    return new;
  end if;

  if new.status is distinct from old.status
     and coalesce(current_setting('korkuj.in_transition', true), '') <> 'on' then
    raise exception 'lessons.status must be changed via transition_lesson()' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_lesson_status
  before insert or update of status on public.lessons
  for each row execute function public.guard_lesson_status();

create function public.log_lesson_created() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.lesson_events (lesson_id, actor_id, from_status, to_status, reason)
  values (new.id, null, null, new.status, 'created');
  return new;
end;
$$;

create trigger log_lesson_created
  after insert on public.lessons
  for each row execute function public.log_lesson_created();
