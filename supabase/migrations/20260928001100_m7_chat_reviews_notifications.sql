-- Korki M7: czat z maskowaniem, notatki, opinie, powiadomienia (kolejka), ranking.

-- ---------------------------------------------------------------------------
-- Czat
-- ---------------------------------------------------------------------------

alter table public.conversations
  add column last_message_at timestamptz,
  add column parent_last_read_at timestamptz,
  add column tutor_last_read_at timestamptz;

-- zgłaszanie niepokojących wiadomości jednym kliknięciem (SPEC.md "Małoletni", pkt 5)
alter table public.messages
  add column reported_at timestamptz,
  add column reported_by uuid references public.profiles (id) on delete set null;

create index messages_flagged_idx on public.messages (created_at desc) where is_masked or reported_at is not null;

-- Realtime na messages (SPEC.md "conversations / messages"); w PGlite publikacji nie ma
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;

-- Czy para płacący + korepetytor ma już opłaconą lekcję (wtedy kontakt nie jest ukrywany).
create function public.has_paid_lesson(p_tutor_id uuid, p_payer_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.lessons l
    join public.students s on s.id = l.student_id
    join public.payments p on p.id = l.payment_id
    where l.tutor_id = p_tutor_id and s.parent_id = p_payer_id
      and l.status in ('confirmed', 'completed', 'paid_out', 'disputed')
      and p.status in ('succeeded', 'partially_refunded')
  );
$$;

create function public.get_or_create_conversation(p_tutor_id uuid, p_payer_id uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.profiles where id = p_payer_id and role in ('parent', 'adult_student') and not is_suspended) then
    raise exception 'payer_not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.tutors where id = p_tutor_id and status = 'active') then
    raise exception 'tutor_not_available' using errcode = '22023';
  end if;

  insert into public.conversations (tutor_id, parent_id, contact_unlocked)
  values (p_tutor_id, p_payer_id, public.has_paid_lesson(p_tutor_id, p_payer_id))
  on conflict (tutor_id, parent_id) do nothing;

  select id into v_id from public.conversations where tutor_id = p_tutor_id and parent_id = p_payer_id;
  return v_id;
end;
$$;

-- Treść maskuje serwer (src/lib/contact-info.ts); tu sprawdzamy uczestnika i zapisujemy.
create function public.post_message(p_conversation_id uuid, p_sender_id uuid, p_body text, p_masked boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.conversations;
  v_id uuid;
begin
  select * into v_conv from public.conversations where id = p_conversation_id for update;
  if not found or p_sender_id not in (v_conv.tutor_id, v_conv.parent_id) then
    raise exception 'not_participant' using errcode = '42501';
  end if;

  insert into public.messages (conversation_id, sender_id, body, is_masked)
  values (p_conversation_id, p_sender_id, p_body, p_masked)
  returning id into v_id;

  update public.conversations
  set last_message_at = now(),
      tutor_last_read_at = case when p_sender_id = tutor_id then now() else tutor_last_read_at end,
      parent_last_read_at = case when p_sender_id = parent_id then now() else parent_last_read_at end
  where id = p_conversation_id;
  return v_id;
end;
$$;

create function public.mark_conversation_read(p_conversation_id uuid, p_user_id uuid) returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversations
  set tutor_last_read_at = case when p_user_id = tutor_id then now() else tutor_last_read_at end,
      parent_last_read_at = case when p_user_id = parent_id then now() else parent_last_read_at end
  where id = p_conversation_id;
$$;

create function public.report_message(p_message_id uuid, p_user_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.messages m
  set reported_at = coalesce(m.reported_at, now()), reported_by = coalesce(m.reported_by, p_user_id)
  from public.conversations c
  where m.id = p_message_id and c.id = m.conversation_id and p_user_id in (c.tutor_id, c.parent_id)
    and m.sender_id <> p_user_id;
  if not found then raise exception 'not_reportable' using errcode = '42501'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Opinie (tylko po odbytej, opłaconej lekcji) i średnia korepetytora
-- ---------------------------------------------------------------------------

alter table public.reviews add constraint reviews_text_no_contact check (public.find_contact_info(text) is null);

create function public.submit_review(p_lesson_id uuid, p_author_id uuid, p_rating smallint, p_text text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
  v_id uuid;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id;
  if not found then raise exception 'lesson_not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.students s where s.id = v_lesson.student_id and s.parent_id = p_author_id) then
    raise exception 'not_lesson_payer' using errcode = '42501';
  end if;
  if v_lesson.status not in ('completed', 'paid_out')
     or v_lesson.completion_reason in ('late_cancel', 'student_no_show')
     or v_lesson.payment_id is null then
    raise exception 'lesson_not_reviewable' using errcode = '22023';
  end if;
  if p_rating not between 1 and 5 then raise exception 'invalid_rating' using errcode = '22023'; end if;

  insert into public.reviews (lesson_id, tutor_id, author_id, rating, text)
  values (p_lesson_id, v_lesson.tutor_id, p_author_id, p_rating, nullif(trim(p_text), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.refresh_tutor_rating() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tutor uuid := coalesce(new.tutor_id, old.tutor_id);
begin
  update public.tutors t
  set rating_avg = s.avg, rating_count = s.cnt
  from (
    select round(avg(rating)::numeric, 2) as avg, count(*)::integer as cnt
    from public.reviews where tutor_id = v_tutor and not is_hidden
  ) s
  where t.id = v_tutor;
  return null;
end;
$$;

create trigger refresh_tutor_rating
  after insert or update of rating, is_hidden or delete on public.reviews
  for each row execute function public.refresh_tutor_rating();

-- ---------------------------------------------------------------------------
-- Powiadomienia: kolejka w notifications, wysyła serwer (/api/cron/send-notifications)
-- ---------------------------------------------------------------------------

alter table public.notifications
  add column dedupe_key text,
  add column scheduled_for timestamptz not null default now(),
  add column sent_via text,
  add column error text;
create unique index notifications_dedupe on public.notifications (user_id, dedupe_key) where dedupe_key is not null;
create index notifications_due_idx on public.notifications (scheduled_for) where sent_at is null;

create function public.enqueue_notification(
  p_user_id uuid,
  p_type text,
  p_payload jsonb,
  p_dedupe_key text,
  p_scheduled_for timestamptz default now()
) returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, payload, channel, dedupe_key, scheduled_for)
  values (p_user_id, p_type, coalesce(p_payload, '{}'::jsonb), 'email', p_dedupe_key, p_scheduled_for)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
$$;

-- Zdarzenia z cyklu życia lekcji → powiadomienia (SPEC.md "Powiadomienia").
create function public.notify_on_lesson_event() returns trigger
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

create trigger notify_on_lesson_event
  after insert on public.lesson_events
  for each row execute function public.notify_on_lesson_event();

create function public.notify_on_lesson_note() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.enqueue_notification(b.payer_id, 'lesson_note', jsonb_build_object('lesson_id', l.id, 'starts_at', l.starts_at),
    'note:' || l.id)
  from public.lessons l join public.bookings b on b.id = l.booking_id
  where l.id = new.lesson_id;
  return new;
end;
$$;

create trigger notify_on_lesson_note
  after insert on public.lesson_notes
  for each row execute function public.notify_on_lesson_note();

-- Powiadomienia zależne od czasu (pg_cron co 10 min).
create function public.enqueue_time_based_notifications() returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before integer;
  v_after integer;
begin
  select count(*) into v_before from public.notifications;

  -- przypomnienia 24 h i 1 h przed lekcją (rodzic + korepetytor)
  perform public.enqueue_notification(who.id, 'lesson_reminder',
    jsonb_build_object('lesson_id', l.id, 'starts_at', l.starts_at, 'hours', h.hours),
    'reminder' || h.hours || ':' || l.id)
  from public.lessons l
  join public.bookings b on b.id = l.booking_id
  cross join (values (24), (1)) as h (hours)
  cross join lateral (values (b.payer_id), (l.tutor_id)) as who (id)
  where l.status = 'confirmed'
    and l.starts_at > now()
    and l.starts_at <= now() + make_interval(hours => h.hours);

  -- korepetytor: oznacz lekcję i dodaj notatkę (1 h po końcu)
  perform public.enqueue_notification(l.tutor_id, 'mark_lesson', jsonb_build_object('lesson_id', l.id, 'starts_at', l.starts_at),
    'mark:' || l.id)
  from public.lessons l
  where l.status = 'confirmed' and l.ends_at <= now() - interval '1 hour' and l.ends_at > now() - interval '24 hours';

  -- prośba o opinię: 2 h po 1., 3. i co 10. lekcji z danym korepetytorem
  perform public.enqueue_notification(x.payer_id, 'review_request', jsonb_build_object('lesson_id', x.id, 'starts_at', x.starts_at),
    'review:' || x.id)
  from (
    select l.id, l.starts_at, l.ends_at, b.payer_id, l.completion_reason, l.status,
           row_number() over (partition by l.tutor_id, l.student_id order by l.starts_at) as nth
    from public.lessons l join public.bookings b on b.id = l.booking_id
    where l.status in ('completed', 'paid_out') and l.payment_id is not null
  ) x
  where (x.nth in (1, 3) or x.nth % 10 = 0)
    and x.completion_reason in ('attended', 'auto')
    and x.ends_at <= now() - interval '2 hours' and x.ends_at > now() - interval '7 days'
    and not exists (select 1 from public.reviews r where r.lesson_id = x.id);

  -- nieprzeczytana wiadomość po 10 min (jedno powiadomienie na "partię" wiadomości)
  perform public.enqueue_notification(
    case when m.sender_id = c.tutor_id then c.parent_id else c.tutor_id end,
    'new_message', jsonb_build_object('conversation_id', c.id),
    'msg:' || m.id)
  from public.conversations c
  join lateral (
    select * from public.messages mm where mm.conversation_id = c.id order by mm.created_at desc limit 1
  ) m on true
  where m.created_at <= now() - interval '10 minutes'
    and m.created_at > now() - interval '2 days'
    and m.created_at > coalesce(case when m.sender_id = c.tutor_id then c.parent_last_read_at else c.tutor_last_read_at end, '-infinity');

  -- pakiet się kończy: 1 lekcja do końca albo 7 dni do wygaśnięcia
  perform public.enqueue_notification(b.payer_id, 'package_ending',
    jsonb_build_object('package_id', p.id, 'left', p.lessons_total - p.lessons_used, 'valid_until', p.valid_until),
    'pkg_ending:' || p.id)
  from public.package_purchases p join public.bookings b on b.id = p.booking_id and b.status = 'confirmed'
  where p.status = 'active'
    and (p.lessons_total - p.lessons_used = 1 or p.valid_until <= now() + interval '7 days');

  -- seria: link do płatności 72 h i 36 h przed (brak karty albo nieudane obciążenie)
  perform public.enqueue_notification(b.payer_id, 'series_payment_due',
    jsonb_build_object('lesson_id', l.id, 'starts_at', l.starts_at, 'amount', l.price),
    'series_pay' || h.hours || ':' || l.id)
  from public.lessons l
  join public.bookings b on b.id = l.booking_id
  cross join (values (72), (36)) as h (hours)
  where l.status = 'scheduled'
    and l.starts_at <= now() + make_interval(hours => h.hours)
    and (b.stripe_payment_method_id is null
         or exists (select 1 from public.payments p where p.lesson_id = l.id and p.status = 'failed'));

  select count(*) into v_after from public.notifications;
  return v_after - v_before;
end;
$$;

create function public.notifications_due(p_limit integer default 50)
returns table (id uuid, user_id uuid, type text, payload jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.user_id, n.type, n.payload
  from public.notifications n
  where n.sent_at is null and n.channel = 'email' and n.scheduled_for <= now()
    and n.error is null
  order by n.scheduled_for
  limit p_limit;
$$;

create function public.mark_notification_sent(p_id uuid, p_via text, p_error text default null) returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications
  set sent_at = case when p_error is null then now() end, sent_via = p_via, error = p_error
  where id = p_id;
$$;

-- ---------------------------------------------------------------------------
-- Ranking (SPEC.md "Algorytm rankingu") i Superkorepetytor — przeliczane co godzinę
-- ---------------------------------------------------------------------------

create function public.recompute_rank_scores() returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  w jsonb := (select value from public.settings where key = 'rank_weights');
  bonus jsonb := (select value from public.settings where key = 'new_tutor_rank_bonus');
  super jsonb := (select value from public.settings where key = 'super_tutor');
  v_count integer;
begin
  with stats as (
    select
      t.id,
      coalesce(t.rating_avg, 0) / 5.0 as rating_norm,
      (select count(*) from public.lessons l
        where l.tutor_id = t.id and l.status in ('completed', 'paid_out') and l.payment_id is not null
          and l.starts_at > now() - interval '90 days') as lessons_90d,
      (select count(*) from public.lessons l
        where l.tutor_id = t.id and l.starts_at > now() - interval '90 days'
          and l.status in ('confirmed', 'completed', 'paid_out', 'cancelled', 'disputed', 'refunded')) as all_90d,
      (select count(*) from public.lessons l
        where l.tutor_id = t.id and l.starts_at > now() - interval '90 days'
          and l.status = 'cancelled' and l.cancelled_by = t.id) as cancelled_90d,
      -- odpowiedź korepetytora na pierwszą wiadomość rodzica: odsetek w 24 h i średni czas
      (select avg(case when r.replied_at is not null and r.replied_at - r.first_at <= interval '24 hours' then 1.0 else 0.0 end)
         from (
           select min(m.created_at) filter (where m.sender_id = c.parent_id) as first_at,
                  (select min(m2.created_at) from public.messages m2
                    where m2.conversation_id = c.id and m2.sender_id = c.tutor_id
                      and m2.created_at > (select min(m3.created_at) from public.messages m3 where m3.conversation_id = c.id and m3.sender_id = c.parent_id)
                  ) as replied_at
           from public.conversations c join public.messages m on m.conversation_id = c.id
           where c.tutor_id = t.id
           group by c.id
         ) r where r.first_at is not null) as response_24h,
      (select avg(extract(epoch from (r.replied_at - r.first_at)) / 3600)
         from (
           select min(m.created_at) filter (where m.sender_id = c.parent_id) as first_at,
                  (select min(m2.created_at) from public.messages m2
                    where m2.conversation_id = c.id and m2.sender_id = c.tutor_id
                      and m2.created_at > (select min(m3.created_at) from public.messages m3 where m3.conversation_id = c.id and m3.sender_id = c.parent_id)
                  ) as replied_at
           from public.conversations c join public.messages m on m.conversation_id = c.id
           where c.tutor_id = t.id
           group by c.id
         ) r where r.replied_at is not null) as avg_response_h,
      (
        (t.photo_url is not null)::int + (char_length(coalesce(t.bio, '')) >= 150)::int + (t.education is not null)::int
        + (t.experience is not null)::int + (t.video_url is not null)::int
        + exists (select 1 from public.tutor_offerings o where o.tutor_id = t.id)::int
        + exists (select 1 from public.availability_rules r where r.tutor_id = t.id)::int
      ) / 7.0 as completeness,
      t.plan,
      t.created_at
    from public.tutors t
    where t.status = 'active'
  )
  update public.tutors t
  set rank_score = round((
        (w ->> 'rating')::numeric * s.rating_norm
        + (w ->> 'lessons_90d')::numeric * least(1, s.lessons_90d / 20.0)
        + (w ->> 'response_24h')::numeric * coalesce(s.response_24h, 0.5)
        + (w ->> 'reliability')::numeric * (1 - case when s.all_90d > 0 then s.cancelled_90d::numeric / s.all_90d else 0 end)
        + (w ->> 'profile_completeness')::numeric * s.completeness
        + (w ->> 'pro')::numeric * (s.plan = 'pro')::int
        + case when s.created_at > now() - make_interval(days => (bonus ->> 'days')::integer) then (bonus ->> 'value')::numeric else 0 end
      )::numeric, 4)::real,
      is_super = s.lessons_90d >= (super ->> 'min_lessons_90d')::integer
        and coalesce(t.rating_avg, 0) >= (super ->> 'min_rating')::numeric
        and (case when s.all_90d > 0 then 100.0 * s.cancelled_90d / s.all_90d else 0 end) < (super ->> 'max_cancel_pct')::numeric
        and coalesce(s.avg_response_h, 999) < (super ->> 'max_avg_response_h')::numeric
  from stats s
  where t.id = s.id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Uprawnienia i harmonogram
-- ---------------------------------------------------------------------------

grant execute on function
  public.has_paid_lesson(uuid, uuid),
  public.get_or_create_conversation(uuid, uuid),
  public.post_message(uuid, uuid, text, boolean),
  public.mark_conversation_read(uuid, uuid),
  public.report_message(uuid, uuid),
  public.submit_review(uuid, uuid, smallint, text),
  public.enqueue_notification(uuid, text, jsonb, text, timestamptz),
  public.enqueue_time_based_notifications(),
  public.notifications_due(integer),
  public.mark_notification_sent(uuid, text, text),
  public.recompute_rank_scores()
to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('korki-enqueue-notifications', '*/10 * * * *', 'select public.enqueue_time_based_notifications()');
    perform cron.schedule('korki-rank-scores', '7 * * * *', 'select public.recompute_rank_scores()');
  end if;
end;
$$;
