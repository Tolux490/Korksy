-- Bezpieczeństwo i RODO: limity prób (logowanie, rejestracja, wiadomości, rezerwacje),
-- usunięcie konta na prośbę użytkownika (blokada od razu, anonimizacja po okresie karencji),
-- załączniki w czacie (prywatny bucket, pobieranie przez podpisany link z serwera),
-- nowe zadania cron: synchronizacja kalendarzy i anonimizacja kont.

-- ---------------------------------------------------------------------------
-- Limity prób: licznik w oknie czasowym. Tylko serwer (brak grantów dla klienta).
-- ---------------------------------------------------------------------------

create table public.rate_limits (
  key text not null check (char_length(key) <= 200),
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;

-- true = można; false = limit przekroczony. Okno stałe (np. 15 min od pełnego kwadransa).
create function public.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into public.rate_limits (key, window_start, hits) values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;
  return v_hits <= p_limit;
end;
$$;

create function public.cleanup_rate_limits() returns integer
language sql
security definer
set search_path = ''
as $$
  with d as (delete from public.rate_limits where window_start < now() - interval '2 days' returning 1)
  select count(*)::integer from d;
$$;

-- ---------------------------------------------------------------------------
-- Usunięcie konta (RODO art. 17). Prośba blokuje konto od razu; po okresie karencji
-- anonimizujemy dane osobowe. Lekcje, płatności i saldo zostają (obowiązek księgowy),
-- ale bez imion, opisów i treści wiadomości.
-- ---------------------------------------------------------------------------

alter table public.profiles add column deletion_requested_at timestamptz;
-- profiles.deleted_at (od M1) = moment anonimizacji

insert into public.settings (key, value, description) values
  ('account_deletion_grace_days', '30'::jsonb,
   'Po ilu dniach od prośby o usunięcie konta anonimizujemy dane (w tym czasie admin może konto przywrócić)')
on conflict (key) do nothing;

-- Co blokuje usunięcie: pieniądze lub lekcje w toku. Puste = można usunąć.
create function public.account_deletion_blockers(p_user_id uuid) returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when exists (
      select 1 from public.lessons l join public.students s on s.id = l.student_id
      where (l.tutor_id = p_user_id or s.parent_id = p_user_id)
        and l.status in ('held', 'scheduled', 'confirmed') and l.ends_at > now()
    ) then 'upcoming_lessons' end,
    case when exists (
      select 1 from public.lessons l join public.students s on s.id = l.student_id
      where (l.status = 'disputed' and (l.tutor_id = p_user_id or s.parent_id = p_user_id))
         or (l.status = 'completed' and l.tutor_id = p_user_id and l.price > 0)
    ) then 'unsettled_lessons' end,
    case when public.wallet_balance(p_user_id) > 0 then 'wallet_balance' end,
    case when exists (
      select 1 from public.package_purchases p join public.students s on s.id = p.student_id
      where s.parent_id = p_user_id and p.status = 'active' and p.lessons_used < p.lessons_total and p.valid_until > now()
    ) then 'active_packages' end,
    case when exists (
      select 1 from public.subscriptions where tutor_id = p_user_id and status in ('active', 'trialing', 'past_due')
    ) then 'active_subscription' end
  ], null);
$$;

-- Zwraca konta logowania do zablokowania w Auth (użytkownik + konta jego dzieci).
create function public.request_account_deletion(p_user_id uuid) returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_blockers text[];
  v_ids uuid[];
begin
  if (select role from public.profiles where id = p_user_id) = 'admin' then
    raise exception 'admin_account' using errcode = '42501';
  end if;
  v_blockers := public.account_deletion_blockers(p_user_id);
  if cardinality(v_blockers) > 0 then
    raise exception 'deletion_blocked:%', array_to_string(v_blockers, ',') using errcode = 'P0001';
  end if;

  v_ids := array[p_user_id] || coalesce(
    (select array_agg(s.user_id) from public.students s where s.parent_id = p_user_id and s.user_id is not null and s.user_id <> p_user_id),
    '{}');
  update public.profiles
  set deletion_requested_at = coalesce(deletion_requested_at, now()), ical_token = gen_random_uuid()
  where id = any(v_ids);
  -- znika z wyszukiwarki, prywatne linki kalendarza przestają działać
  update public.tutors set status = 'suspended', ical_token = gen_random_uuid() where id = p_user_id;
  delete from public.tutor_external_calendars where tutor_id = p_user_id;
  return v_ids;
end;
$$;

-- Przywrócenie w okresie karencji (admin, na prośbę użytkownika).
create function public.cancel_account_deletion(p_user_id uuid) returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if exists (select 1 from public.profiles where id = p_user_id and deleted_at is not null) then
    raise exception 'already_anonymized' using errcode = '22023';
  end if;
  v_ids := array[p_user_id] || coalesce(
    (select array_agg(s.user_id) from public.students s where s.parent_id = p_user_id and s.user_id is not null and s.user_id <> p_user_id),
    '{}');
  update public.profiles set deletion_requested_at = null where id = any(v_ids);
  update public.tutors set status = case when terms_accepted_at is not null then 'active'::public.tutor_status else 'draft' end
  where id = p_user_id and status = 'suspended'
    and not exists (select 1 from public.profiles where id = p_user_id and is_suspended);
  return v_ids;
end;
$$;

create function public.accounts_due_for_anonymization() returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles p
  where p.deletion_requested_at is not null and p.deleted_at is null
    and p.deletion_requested_at <= now() - make_interval(days => coalesce(
      (select (value #>> '{}')::int from public.settings where key = 'account_deletion_grace_days'), 30))
    -- konto dziecka anonimizujemy razem z rodzicem
    and not exists (select 1 from public.students s where s.user_id = p.id and s.parent_id <> p.id)
  order by p.deletion_requested_at
  limit 50;
$$;

-- Anonimizacja: zostawiamy szkielet (kwoty, daty, statusy) dla księgowości i drugiej strony lekcji.
-- Zwraca konta logowania do usunięcia z Auth. Pliki (zdjęcie, dokumenty, załączniki) kasuje serwer.
create function public.anonymize_account(p_user_id uuid) returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_lessons uuid[];
begin
  if not exists (select 1 from public.profiles where id = p_user_id and deletion_requested_at is not null) then
    raise exception 'deletion_not_requested' using errcode = '22023';
  end if;
  v_ids := array[p_user_id] || coalesce(
    (select array_agg(s.user_id) from public.students s where s.parent_id = p_user_id and s.user_id is not null and s.user_id <> p_user_id),
    '{}');
  select coalesce(array_agg(l.id), '{}') into v_lessons
  from public.lessons l join public.students s on s.id = l.student_id where s.parent_id = p_user_id;

  update public.profiles
  set full_name = 'Usunięte konto', phone = null, city = null, marketing_consent = false,
      deleted_at = now(), deletion_requested_at = coalesce(deletion_requested_at, now()), ical_token = gen_random_uuid()
  where id = any(v_ids);

  -- korepetytor: profil publiczny bez danych (opinie i historia lekcji zostają przy pustym profilu)
  update public.tutors
  set display_name = 'Usunięte konto', slug = 'usuniete-' || substr(md5(id::text), 1, 12),
      bio = null, education = null, experience = null, video_url = null, photo_url = null,
      address = null, district = null, lat = null, lng = null, status = 'suspended'
  where id = p_user_id;
  update public.verifications set document_path = null, review_note = null where tutor_id = p_user_id;
  update public.invites set email = null where tutor_id = p_user_id;
  delete from public.tutor_external_calendars where tutor_id = p_user_id;

  -- rodzic / dorosły uczeń: dzieci bez imion i opisów, notatki o nich usunięte
  update public.students set first_name = 'Uczeń', goals = null, notes = null where parent_id = p_user_id;
  delete from public.lesson_notes where lesson_id = any(v_lessons);
  delete from public.lesson_private_notes where lesson_id = any(v_lessons);
  update public.lessons set address = null where id = any(v_lessons) and address is not null;
  update public.bookings set notes = null where payer_id = p_user_id and notes is not null;

  update public.messages set body = 'Wiadomość usunięta.', attachments = '[]'::jsonb where sender_id = any(v_ids);
  update public.reviews set text = null where author_id = any(v_ids);
  delete from public.notifications where user_id = any(v_ids);
  return v_ids;
end;
$$;

-- ---------------------------------------------------------------------------
-- Załączniki w czacie: prywatny bucket bez polityk dla klienta. Serwer wydaje
-- podpisany link do wgrania (tylko uczestnikowi rozmowy) i do pobrania (po RLS wiadomości).
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-attachments', 'chat-attachments', false, 10485760, array[
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
])
on conflict (id) do nothing;

drop function public.post_message(uuid, uuid, text, boolean);

-- p_attachments: [{path, name, size, type}], pliki muszą leżeć w folderze tej rozmowy.
create function public.post_message(
  p_conversation_id uuid, p_sender_id uuid, p_body text, p_masked boolean, p_attachments jsonb default '[]'::jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.conversations;
  v_id uuid;
  v_item jsonb;
begin
  select * into v_conv from public.conversations where id = p_conversation_id for update;
  if not found or p_sender_id not in (v_conv.tutor_id, v_conv.parent_id) then
    raise exception 'not_participant' using errcode = '42501';
  end if;

  if jsonb_typeof(coalesce(p_attachments, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) > 3 then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;
  for v_item in select * from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) loop
    if not (v_item ? 'path' and v_item ? 'name')
       or (v_item->>'path') not like p_conversation_id::text || '/%'
       or char_length(v_item->>'name') not between 1 and 200
       or not exists (select 1 from storage.objects o where o.bucket_id = 'chat-attachments' and o.name = v_item->>'path') then
      raise exception 'invalid_attachments' using errcode = '22023';
    end if;
  end loop;

  insert into public.messages (conversation_id, sender_id, body, is_masked, attachments)
  values (p_conversation_id, p_sender_id, p_body, p_masked, coalesce(p_attachments, '[]'::jsonb))
  returning id into v_id;

  update public.conversations
  set last_message_at = now(),
      tutor_last_read_at = case when p_sender_id = tutor_id then now() else tutor_last_read_at end,
      parent_last_read_at = case when p_sender_id = parent_id then now() else parent_last_read_at end
  where id = p_conversation_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cron: dochodzą synchronizacja kalendarzy (co 15 min) i porządki dzienne.
-- ---------------------------------------------------------------------------

create or replace function public.configure_app_cron(p_app_url text, p_secret text) returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := rtrim(p_app_url, '/');
  v_jobs text[][] := array[
    ['korki-app-expire-holds', '*/5 * * * *', '/api/cron/expire-holds'],
    ['korki-app-send-notifications', '2-59/10 * * * *', '/api/cron/send-notifications'],
    ['korki-app-release-payouts', '17 * * * *', '/api/cron/release-payouts'],
    ['korki-app-charge-upcoming', '37 * * * *', '/api/cron/charge-upcoming'],
    ['korki-app-expire-packages', '45 3 * * *', '/api/cron/expire-packages'],
    ['korki-app-sync-calendars', '7-59/15 * * * *', '/api/cron/sync-calendars'],
    ['korki-app-daily-cleanup', '30 2 * * *', '/api/cron/daily-cleanup']
  ];
  v_names text[] := '{}';
  i int;
begin
  if v_url !~ '^https?://[^/]+' then
    raise exception 'invalid_url' using errcode = '22023';
  end if;
  if char_length(coalesce(p_secret, '')) < 16 then
    raise exception 'secret_too_short' using errcode = '22023';
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron')
     or not exists (select 1 from pg_extension where extname = 'pg_net')
     or not exists (select 1 from pg_namespace where nspname = 'vault') then
    raise exception 'pg_cron, pg_net and vault required' using errcode = '0A000';
  end if;

  perform vault.update_secret(s.id, v_url) from vault.secrets s where s.name = 'korki_app_url';
  if not found then
    perform vault.create_secret(v_url, 'korki_app_url', 'Adres aplikacji dla pg_cron');
  end if;
  perform vault.update_secret(s.id, p_secret) from vault.secrets s where s.name = 'korki_cron_secret';
  if not found then
    perform vault.create_secret(p_secret, 'korki_cron_secret', 'CRON_SECRET dla /api/cron/*');
  end if;

  for i in 1 .. array_length(v_jobs, 1) loop
    perform cron.schedule(v_jobs[i][1], v_jobs[i][2], format(
      $job$select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'korki_app_url') || %L,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'korki_cron_secret')
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 55000
      )$job$, v_jobs[i][3]));
    v_names := v_names || v_jobs[i][1];
  end loop;
  return v_names;
end;
$$;

grant execute on function
  public.hit_rate_limit(text, integer, integer),
  public.cleanup_rate_limits(),
  public.account_deletion_blockers(uuid),
  public.request_account_deletion(uuid),
  public.cancel_account_deletion(uuid),
  public.accounts_due_for_anonymization(),
  public.anonymize_account(uuid),
  public.post_message(uuid, uuid, text, boolean, jsonb)
to service_role;
