-- Rejestracja przez Google / Apple: konto powstaje bez wyboru roli i bez zgód (18+, regulamin).
-- Takie konto ma signup_completed_at = null, a aplikacja kieruje je na /witaj, gdzie użytkownik
-- wybiera rolę i akceptuje regulamin. Rejestracja formularzem i konta zakładane przez serwer
-- (rola w metadanych) są kompletne od razu.

alter table public.profiles add column signup_completed_at timestamptz;
update public.profiles set signup_completed_at = created_at;

create or replace function public.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app_role text := new.raw_app_meta_data ->> 'role';
  v_user_role text := new.raw_user_meta_data ->> 'role';
  v_full_name text := left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 120);
  v_role public.user_role;
  v_complete boolean := true;
begin
  if v_app_role in ('parent', 'adult_student', 'student_minor', 'tutor', 'admin') then
    v_role := v_app_role::public.user_role;
  elsif v_user_role in ('parent', 'adult_student', 'tutor') then
    v_role := v_user_role::public.user_role;
  else
    -- logowanie zewnętrzne (Google, Apple): rola i zgody na /witaj
    v_role := 'parent';
    v_complete := false;
  end if;

  insert into public.profiles (id, role, full_name, marketing_consent, signup_completed_at)
  values (
    new.id,
    v_role,
    v_full_name,
    coalesce(new.raw_user_meta_data ->> 'marketing_consent', '') = 'true',
    case when v_complete then now() end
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

-- Dokończenie rejestracji (serwer, po sprawdzeniu zgód w formularzu). Jednorazowe.
create function public.complete_signup(p_user_id uuid, p_role public.user_role, p_full_name text, p_marketing boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_name text := left(trim(coalesce(p_full_name, '')), 120);
begin
  if p_role not in ('parent', 'adult_student', 'tutor') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_profile.signup_completed_at is not null then
    raise exception 'already_completed' using errcode = '22023';
  end if;

  update public.profiles
  set role = p_role, full_name = v_name, marketing_consent = coalesce(p_marketing, false), signup_completed_at = now()
  where id = p_user_id;

  if p_role = 'tutor' then
    insert into public.tutors (id, slug, display_name)
    values (p_user_id, public.unique_tutor_slug(v_name), public.public_display_name(v_name))
    on conflict (id) do nothing;
  elsif p_role = 'adult_student' and not exists (select 1 from public.students where user_id = p_user_id) then
    insert into public.students (parent_id, user_id, first_name, level)
    values (p_user_id, p_user_id, left(coalesce(nullif(split_part(v_name, ' ', 1), ''), 'Ja'), 60), 'dorosli');
  end if;
end;
$$;

grant execute on function public.complete_signup(uuid, public.user_role, text, boolean) to service_role;
