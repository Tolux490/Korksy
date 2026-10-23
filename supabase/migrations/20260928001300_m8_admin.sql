-- M8: panel admina (SPEC.md "Funkcje: panel admina").
--  - log audytu działań admina (ręczne zmiany statusów, decyzje, zawieszenia, podgląd dokumentów),
--  - weryfikacja do znaczka „Zweryfikowany”: prywatny bucket z dokumentami, kolejka, decyzja z powodem,
--  - moderacja: zgłaszanie opinii, zamykanie zgłoszeń wiadomości i opinii,
--  - ręczna zmiana statusu lekcji z obowiązkowym komentarzem,
--  - statystyki (GMV, przychód po kosztach Stripe, aktywni, odwołania, konwersja próbnej),
--  - harmonogram endpointów aplikacji (/api/cron/*) przez pg_cron + pg_net, sekret w Vault.

-- ---------------------------------------------------------------------------
-- Log audytu
-- ---------------------------------------------------------------------------

create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (char_length(action) <= 60),
  target_type text not null check (char_length(target_type) <= 40),
  target_id text,
  comment text check (char_length(comment) <= 2000),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
create index admin_audit_log_target_idx on public.admin_audit_log (target_type, target_id, created_at desc);

alter table public.admin_audit_log enable row level security;
grant select on public.admin_audit_log to authenticated;
create policy admin_audit_log_select on public.admin_audit_log for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Weryfikacja (znaczek „Zweryfikowany”)
-- ---------------------------------------------------------------------------

create type public.verification_status as enum ('none', 'submitted', 'approved', 'rejected', 'needs_changes');

alter table public.verifications
  add column status public.verification_status not null default 'none',
  add column review_note text check (char_length(review_note) <= 1000),
  add column submitted_at timestamptz,
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references public.profiles (id) on delete set null;

create index verifications_queue_idx on public.verifications (submitted_at) where status = 'submitted';

-- Dokumenty: prywatny bucket, korepetytor wgrywa do swojego folderu, czyta tylko serwer (podpisany URL dla admina).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification-docs', 'verification-docs', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy verification_docs_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.current_user_role() = 'tutor'
  );
create policy verification_docs_select_own on storage.objects for select to authenticated
  using (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy verification_docs_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Zgłoszenie dokumentu (serwer sprawdza, że plik leży w folderze korepetytora).
create function public.submit_verification(p_tutor_id uuid, p_document_path text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if split_part(p_document_path, '/', 1) <> p_tutor_id::text then
    raise exception 'invalid_document_path' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tutors where id = p_tutor_id) then
    raise exception 'not_a_tutor' using errcode = '42501';
  end if;

  insert into public.verifications (tutor_id, document_path, status, submitted_at, review_note)
  values (p_tutor_id, p_document_path, 'submitted', now(), null)
  on conflict (tutor_id) do update
    set document_path = excluded.document_path,
        status = 'submitted',
        submitted_at = now(),
        review_note = null;
end;
$$;

create function public.decide_verification(
  p_tutor_id uuid,
  p_admin_id uuid,
  p_decision public.verification_status,
  p_note text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = p_admin_id and role = 'admin') then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected', 'needs_changes') then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;
  if p_decision <> 'approved' and nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'note_required' using errcode = '22023';
  end if;

  update public.verifications
  set status = p_decision,
      review_note = nullif(trim(coalesce(p_note, '')), ''),
      id_verified = (p_decision = 'approved'),
      register_check_at = case when p_decision = 'approved' then now() else register_check_at end,
      reviewed_at = now(),
      reviewed_by = p_admin_id
  where tutor_id = p_tutor_id;
  if not found then
    raise exception 'verification_not_found' using errcode = 'P0002';
  end if;

  update public.tutors set is_verified = (p_decision = 'approved') where id = p_tutor_id;

  insert into public.admin_audit_log (actor_id, action, target_type, target_id, comment, details)
  values (p_admin_id, 'verification_' || p_decision, 'tutor', p_tutor_id::text, p_note, '{}'::jsonb);

  perform public.enqueue_notification(p_tutor_id, 'verification_decision',
    jsonb_build_object('decision', p_decision, 'note', p_note), 'verification:' || p_tutor_id || ':' || now());
end;
$$;

-- ---------------------------------------------------------------------------
-- Moderacja: zgłaszanie opinii, zamykanie zgłoszeń
-- ---------------------------------------------------------------------------

alter table public.reviews
  add column reported_at timestamptz,
  add column reported_by uuid references public.profiles (id) on delete set null,
  add column moderated_at timestamptz;

alter table public.messages
  add column moderated_at timestamptz;

create index reviews_reported_idx on public.reviews (reported_at desc) where reported_at is not null and moderated_at is null;

create function public.report_review(p_review_id uuid, p_user_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.reviews
  set reported_at = coalesce(reported_at, now()),
      reported_by = coalesce(reported_by, p_user_id),
      moderated_at = null
  where id = p_review_id and author_id <> p_user_id;
  if not found then
    raise exception 'review_not_reportable' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Ręczna zmiana statusu lekcji (SPEC: "z obowiązkowym komentarzem (log audytu)")
-- Nie rusza pieniędzy — zwroty i wypłaty robi admin osobno (spory / płatności).
-- ---------------------------------------------------------------------------

create function public.admin_set_lesson_status(
  p_lesson_id uuid,
  p_to public.lesson_status,
  p_admin_id uuid,
  p_comment text
) returns public.lessons
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.lesson_status;
  v_lesson public.lessons;
begin
  if not exists (select 1 from public.profiles where id = p_admin_id and role = 'admin') then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if nullif(trim(coalesce(p_comment, '')), '') is null then
    raise exception 'comment_required' using errcode = '22023';
  end if;
  if p_to not in ('confirmed', 'cancelled', 'completed', 'disputed', 'refunded', 'paid_out') then
    raise exception 'status_not_settable' using errcode = '22023';
  end if;

  select status into v_from from public.lessons where id = p_lesson_id;
  if not found then
    raise exception 'lesson_not_found' using errcode = 'P0002';
  end if;

  v_lesson := public.transition_lesson(p_lesson_id, p_to, p_admin_id, 'admin: ' || trim(p_comment), null, true);

  insert into public.admin_audit_log (actor_id, action, target_type, target_id, comment, details)
  values (p_admin_id, 'lesson_status', 'lesson', p_lesson_id::text, trim(p_comment),
          jsonb_build_object('from', v_from, 'to', p_to));
  return v_lesson;
end;
$$;

-- ---------------------------------------------------------------------------
-- Statystyki
-- ---------------------------------------------------------------------------

insert into public.settings (key, value, description) values
  ('stripe_fee_estimate', '{"rate_bps": 150, "fixed_grosze": 100}'::jsonb,
   'Szacunkowy koszt Stripe na płatność (do statystyk przychodu): round(kwota * rate_bps / 10000) + fixed_grosze')
on conflict (key) do nothing;

create function public.admin_stats(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_fee jsonb := coalesce((select value from public.settings where key = 'stripe_fee_estimate'),
                          '{"rate_bps": 150, "fixed_grosze": 100}'::jsonb);
  v_paid bigint;
  v_payments bigint;
  v_stripe_cost bigint;
  v_refunds bigint;
  v_platform_fee bigint;
  v_tutor_net bigint;
  v_active_tutors bigint;
  v_tutors_with_lessons bigint;
  v_students bigint;
  v_booked bigint;
  v_abandoned bigint;
  v_cancelled bigint;
  v_trial_pairs bigint;
  v_converted bigint;
  v_pro bigint;
begin
  select coalesce(sum(amount), 0), count(*),
         coalesce(sum(round(amount * (v_fee ->> 'rate_bps')::numeric / 10000) + (v_fee ->> 'fixed_grosze')::int), 0)
  into v_paid, v_payments, v_stripe_cost
  from public.payments
  where status in ('succeeded', 'partially_refunded', 'refunded') and created_at >= p_from and created_at < p_to;

  select coalesce(sum(amount), 0) into v_refunds
  from public.refunds where created_at >= p_from and created_at < p_to;

  -- prowizja zarobiona = lekcje, które się odbyły (lub późne odwołanie) w okresie
  select coalesce(sum(platform_fee), 0), coalesce(sum(tutor_net), 0)
  into v_platform_fee, v_tutor_net
  from public.lessons
  where status in ('completed', 'paid_out') and starts_at >= p_from and starts_at < p_to;

  select count(*) into v_active_tutors from public.tutors where status = 'active';

  select count(distinct tutor_id), count(distinct student_id)
  into v_tutors_with_lessons, v_students
  from public.lessons
  where status in ('confirmed', 'completed', 'paid_out', 'disputed') and starts_at >= p_from and starts_at < p_to;

  -- rezerwacje zakończone płatnością vs porzucone (blokada wygasła bez płatności)
  select count(*) filter (where status <> 'expired'), count(*) filter (where status = 'expired')
  into v_booked, v_abandoned
  from public.lessons
  where status <> 'held' and status <> 'scheduled' and created_at >= p_from and created_at < p_to;

  select count(*) into v_cancelled
  from public.lessons
  where status in ('cancelled', 'refunded') and created_at >= p_from and created_at < p_to;

  -- konwersja lekcja próbna → stały uczeń: para z próbną w okresie, która potem opłaciła zwykłą lekcję
  with trials as (
    select distinct l.tutor_id, l.student_id, l.starts_at
    from public.lessons l join public.bookings b on b.id = l.booking_id
    where b.type = 'trial' and l.status in ('completed', 'paid_out') and l.starts_at >= p_from and l.starts_at < p_to
  )
  select count(*), count(*) filter (where exists (
    select 1 from public.lessons l2 join public.bookings b2 on b2.id = l2.booking_id
    where l2.tutor_id = t.tutor_id and l2.student_id = t.student_id and b2.type <> 'trial'
      and l2.starts_at > t.starts_at and l2.status in ('confirmed', 'completed', 'paid_out', 'disputed')
  ))
  into v_trial_pairs, v_converted
  from trials t;

  select count(*) into v_pro from public.tutors where plan = 'pro';

  return jsonb_build_object(
    'gmv', v_paid - v_refunds,
    'paid', v_paid,
    'payments', v_payments,
    'refunds', v_refunds,
    'platform_fee', v_platform_fee,
    'tutor_net', v_tutor_net,
    'stripe_cost_estimate', v_stripe_cost,
    'platform_revenue', v_platform_fee - v_stripe_cost,
    'pro_tutors', v_pro,
    'active_tutors', v_active_tutors,
    'tutors_with_lessons', v_tutors_with_lessons,
    'active_students', v_students,
    'booked', v_booked,
    'abandoned', v_abandoned,
    'cancelled', v_cancelled,
    'trial_pairs', v_trial_pairs,
    'trial_converted', v_converted
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Harmonogram endpointów aplikacji (/api/cron/*): pg_cron → pg_net, adres i sekret w Supabase Vault.
-- Wołane raz po wdrożeniu: npx tsx scripts/schedule-cron.mts https://twoja-aplikacja.vercel.app
-- PL/pgSQL rozwiązuje nazwy przy wykonaniu, więc w testach (PGlite bez pg_cron / pg_net / vault) funkcja się tworzy.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end;
$$;

create function public.configure_app_cron(p_app_url text, p_secret text) returns text[]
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
    ['korki-app-expire-packages', '45 3 * * *', '/api/cron/expire-packages']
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

  -- sekrety w Vault (zaszyfrowane), nie w treści zadań cron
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

-- ---------------------------------------------------------------------------
-- Uprawnienia: wszystko tylko dla serwera (service role). Klient czyta log przez RLS.
-- ---------------------------------------------------------------------------

grant execute on function
  public.submit_verification(uuid, text),
  public.decide_verification(uuid, uuid, public.verification_status, text),
  public.report_review(uuid, uuid),
  public.admin_set_lesson_status(uuid, public.lesson_status, uuid, text),
  public.admin_stats(timestamptz, timestamptz),
  public.configure_app_cron(text, text)
to service_role;
