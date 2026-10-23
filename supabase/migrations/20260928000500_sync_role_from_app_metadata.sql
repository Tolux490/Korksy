-- Rola z app_metadata przy aktualizacji auth.users.
--
-- GoTrue (auth.admin.createUser) wstawia użytkownika z domyślnym app_metadata
-- ({"provider": ...}) i dopiero kolejnym UPDATE-em dopisuje własne pola, np. role.
-- handle_new_user widzi więc przy INSERT rolę domyślną. Ten trigger nadrabia to
-- przy UPDATE. app_metadata może zmieniać wyłącznie serwer (service role),
-- więc to bezpieczny kanał nadawania ról admin i student_minor.

create function public.sync_role_from_app_metadata() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := new.raw_app_meta_data ->> 'role';
  v_full_name text;
begin
  if v_role is null
     or v_role not in ('parent', 'adult_student', 'student_minor', 'tutor', 'admin')
     or v_role is not distinct from (old.raw_app_meta_data ->> 'role') then
    return new;
  end if;

  update public.profiles
  set role = v_role::public.user_role
  where id = new.id and role is distinct from v_role::public.user_role
  returning full_name into v_full_name;

  if v_role = 'tutor' and v_full_name is not null then
    insert into public.tutors (id, slug, display_name)
    values (new.id, public.unique_tutor_slug(v_full_name), public.public_display_name(v_full_name))
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

revoke execute on function public.sync_role_from_app_metadata() from public, anon, authenticated;

create trigger on_auth_user_app_metadata_updated
  after update of raw_app_meta_data on auth.users
  for each row execute function public.sync_role_from_app_metadata();
