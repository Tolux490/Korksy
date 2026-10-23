-- Korki M5: odwołania, przeniesienia, oznaczanie odbycia, auto-zakończenie, spory, wypłaty.
-- Decyzję o zwrocie podejmuje serwer (src/lib/booking/cancellation.ts), te funkcje
-- sprawdzają uprawnienia i zapisują skutki atomowo. Operacje Stripe (zwrot, przelew)
-- robi serwer; tu zapisujemy ich wynik. Wszystko tylko dla service role.

alter table public.tutors add column no_show_count integer not null default 0;

-- ---------------------------------------------------------------------------
-- Pomocnicze
-- ---------------------------------------------------------------------------

create function public.setting_int(p_key text, p_default integer) returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value)::integer from public.settings where key = p_key), p_default);
$$;

-- ---------------------------------------------------------------------------
-- Odwołanie
-- ---------------------------------------------------------------------------

-- p_outcome z decideCancellation: 'refund' | 'free' → cancelled, 'late_cancel' → completed (late_cancel).
create function public.cancel_lesson(
  p_lesson_id uuid,
  p_actor_id uuid,
  p_by text,
  p_outcome text,
  p_reason text default null
) returns public.lessons
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id for update;
  if not found then raise exception 'lesson_not_found' using errcode = 'P0002'; end if;
  if v_lesson.status <> 'confirmed' then raise exception 'lesson_not_cancellable' using errcode = '22023'; end if;

  if p_by = 'student' then
    if not exists (
      select 1 from public.students s
      where s.id = v_lesson.student_id and s.parent_id = p_actor_id
    ) then
      raise exception 'not_lesson_payer' using errcode = '42501';
    end if;
    if v_lesson.starts_at <= now() then raise exception 'lesson_started' using errcode = '22023'; end if;
    if p_outcome not in ('refund', 'free', 'late_cancel') then raise exception 'invalid_outcome' using errcode = '22023'; end if;
  elsif p_by = 'tutor' then
    if v_lesson.tutor_id <> p_actor_id then raise exception 'not_lesson_tutor' using errcode = '42501'; end if;
    if p_outcome not in ('refund', 'free') then raise exception 'invalid_outcome' using errcode = '22023'; end if;
  else
    raise exception 'invalid_actor' using errcode = '22023';
  end if;

  if p_outcome = 'late_cancel' then
    v_lesson := public.transition_lesson(p_lesson_id, 'completed', p_actor_id, coalesce(p_reason, 'late_cancel'), 'late_cancel');
    update public.lessons set cancelled_at = now(), cancelled_by = p_actor_id where id = p_lesson_id
    returning * into v_lesson;
  else
    v_lesson := public.transition_lesson(
      p_lesson_id, 'cancelled', p_actor_id,
      coalesce(p_reason, case when p_by = 'tutor' then 'tutor_cancelled' else 'student_cancelled' end)
    );
  end if;

  if p_by = 'tutor' then
    update public.tutors set cancellation_count = cancellation_count + 1 where id = v_lesson.tutor_id;
  end if;

  -- odwołane przed zapłatą za całą rezerwację → rezerwacja też odwołana
  update public.bookings b set status = 'cancelled'
  where b.id = v_lesson.booking_id
    and not exists (
      select 1 from public.lessons l
      where l.booking_id = b.id and l.status not in ('cancelled', 'expired')
    );

  return v_lesson;
end;
$$;

-- ---------------------------------------------------------------------------
-- Po lekcji: oznaczenie przez korepetytora i automat
-- ---------------------------------------------------------------------------

create function public.mark_lesson_outcome(p_lesson_id uuid, p_actor_id uuid, p_outcome public.completion_reason)
returns public.lessons
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id for update;
  if not found then raise exception 'lesson_not_found' using errcode = 'P0002'; end if;
  if v_lesson.tutor_id <> p_actor_id then raise exception 'not_lesson_tutor' using errcode = '42501'; end if;
  if p_outcome not in ('attended', 'student_no_show') then raise exception 'invalid_outcome' using errcode = '22023'; end if;
  if v_lesson.starts_at > now() then raise exception 'lesson_not_started' using errcode = '22023'; end if;
  if v_lesson.status <> 'confirmed' then raise exception 'lesson_not_confirmed' using errcode = '22023'; end if;

  return public.transition_lesson(
    p_lesson_id, 'completed', p_actor_id,
    case p_outcome when 'attended' then 'marked_attended' else 'student_no_show' end,
    p_outcome
  );
end;
$$;

-- Brak reakcji korepetytora = lekcja odbyta X h po końcu (SPEC.md "Lekcje", pkt 2).
create function public.auto_complete_lessons() returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
  v_after interval := make_interval(hours => public.setting_int('auto_complete_after_h', 24));
begin
  for v_id in
    select id from public.lessons
    where status = 'confirmed' and ends_at + v_after < now()
    for update skip locked
  loop
    perform public.transition_lesson(v_id, 'completed', null, 'auto_completed', 'auto');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Spory
-- ---------------------------------------------------------------------------

create function public.open_dispute(p_lesson_id uuid, p_actor_id uuid, p_reason text, p_description text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
  v_id uuid;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id for update;
  if not found then raise exception 'lesson_not_found' using errcode = 'P0002'; end if;
  if not exists (
    select 1 from public.students s where s.id = v_lesson.student_id and s.parent_id = p_actor_id
  ) then
    raise exception 'not_lesson_payer' using errcode = '42501';
  end if;
  if v_lesson.status <> 'completed' then raise exception 'lesson_not_disputable' using errcode = '22023'; end if;
  if v_lesson.price = 0 then raise exception 'free_lesson_not_disputable' using errcode = '22023'; end if;
  if now() > v_lesson.ends_at + make_interval(hours => public.setting_int('dispute_window_h', 48)) then
    raise exception 'dispute_window_closed' using errcode = '22023';
  end if;
  if p_reason not in ('tutor_no_show', 'lesson_quality', 'technical', 'other') then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;

  insert into public.disputes (lesson_id, opened_by, reason, description)
  values (p_lesson_id, p_actor_id, p_reason, nullif(trim(p_description), ''))
  returning id into v_id;

  perform public.transition_lesson(p_lesson_id, 'disputed', p_actor_id, 'dispute_opened: ' || p_reason);
  return v_id;
end;
$$;

-- Decyzja admina (SPEC.md "Panel admina", pkt 4). Operacje Stripe (zwrot, przelew)
-- wykonuje serwer przed wywołaniem; tu zapis skutków:
--   refund        → pełny zwrot, lekcja refunded
--   tutor_no_show → pełny zwrot, lekcja cancelled, +1 do nieobecności (próg = zawieszenie)
--   partial       → częściowy zwrot + przelew reszty, lekcja paid_out
--   payout        → bez zwrotu, przelew całości, lekcja paid_out
create function public.resolve_dispute(
  p_dispute_id uuid,
  p_admin_id uuid,
  p_decision text,
  p_refund_amount integer,
  p_stripe_transfer_id text,
  p_transfer_amount integer,
  p_note text
) returns public.lessons
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispute public.disputes;
  v_lesson public.lessons;
  v_transfer_id uuid;
begin
  if not exists (select 1 from public.profiles where id = p_admin_id and role = 'admin') then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'note_required' using errcode = '22023';
  end if;

  select * into v_dispute from public.disputes where id = p_dispute_id for update;
  if not found or v_dispute.status <> 'open' then raise exception 'dispute_not_open' using errcode = '22023'; end if;
  select * into v_lesson from public.lessons where id = v_dispute.lesson_id for update;

  if p_decision in ('partial', 'payout') and p_transfer_amount > 0 then
    insert into public.transfers (lesson_id, tutor_id, amount, stripe_transfer_id, status)
    values (v_lesson.id, v_lesson.tutor_id, p_transfer_amount, p_stripe_transfer_id, 'paid')
    returning id into v_transfer_id;
    update public.lessons set transfer_id = v_transfer_id, tutor_net = p_transfer_amount,
      platform_fee = price - p_transfer_amount
    where id = v_lesson.id;
  end if;

  case p_decision
    when 'refund' then
      v_lesson := public.transition_lesson(v_lesson.id, 'refunded', p_admin_id, 'dispute: ' || p_note);
    when 'tutor_no_show' then
      v_lesson := public.transition_lesson(v_lesson.id, 'cancelled', p_admin_id, 'dispute tutor_no_show: ' || p_note);
      update public.tutors
      set no_show_count = no_show_count + 1,
          status = case when no_show_count + 1 >= public.setting_int('tutor_no_show_suspend_after', 3)
                     then 'suspended'::public.tutor_status else status end
      where id = v_lesson.tutor_id;
    when 'partial', 'payout' then
      v_lesson := public.transition_lesson(v_lesson.id, 'paid_out', p_admin_id, 'dispute ' || p_decision || ': ' || p_note);
    else
      raise exception 'invalid_decision' using errcode = '22023';
  end case;

  update public.disputes
  set status = case p_decision when 'refund' then 'refund' when 'tutor_no_show' then 'refund'
                 when 'partial' then 'partial' else 'payout' end::public.dispute_status,
      resolution_amount = coalesce(p_refund_amount, 0),
      admin_id = p_admin_id,
      resolved_at = now()
  where id = p_dispute_id;

  return v_lesson;
end;
$$;

-- ---------------------------------------------------------------------------
-- Wypłaty (SPEC.md "Wypłata po lekcji")
-- ---------------------------------------------------------------------------

-- Lekcje gotowe do wypłaty: completed, minęło okno sporu, brak otwartego sporu.
-- ready = korepetytor ma aktywne wypłaty Stripe albo kwota do przelania to 0.
create function public.payouts_due(p_limit integer default 50)
returns table (
  lesson_id uuid,
  tutor_id uuid,
  stripe_account_id text,
  tutor_net integer,
  charge_id text,
  booking_id uuid,
  ready boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.tutor_id, t.stripe_account_id, coalesce(l.tutor_net, 0), p.stripe_charge_id, l.booking_id,
         (coalesce(l.tutor_net, 0) = 0) or (t.payouts_enabled and t.stripe_account_id is not null and p.stripe_charge_id is not null)
  from public.lessons l
  join public.tutors t on t.id = l.tutor_id
  left join public.payments p on p.id = l.payment_id
  where l.status = 'completed'
    and l.ends_at + make_interval(hours => public.setting_int('dispute_window_h', 48)) < now()
    and not exists (select 1 from public.disputes d where d.lesson_id = l.id and d.status = 'open')
  order by l.ends_at
  limit p_limit;
$$;

-- Zapis wykonanego przelewu Stripe (albo wypłaty zerowej) i completed → paid_out.
create function public.record_payout(p_lesson_id uuid, p_stripe_transfer_id text, p_amount integer)
returns public.lessons
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
  v_transfer_id uuid;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id for update;
  if v_lesson.status = 'paid_out' then return v_lesson; end if;
  if v_lesson.status <> 'completed' then raise exception 'lesson_not_completed' using errcode = '22023'; end if;

  if p_amount > 0 then
    insert into public.transfers (lesson_id, tutor_id, amount, stripe_transfer_id, status)
    values (p_lesson_id, v_lesson.tutor_id, p_amount, p_stripe_transfer_id, 'paid')
    on conflict (lesson_id) do update set stripe_transfer_id = excluded.stripe_transfer_id, status = 'paid'
    returning id into v_transfer_id;
    update public.lessons set transfer_id = v_transfer_id where id = p_lesson_id;
  end if;

  return public.transition_lesson(p_lesson_id, 'paid_out', null, 'payout_released');
end;
$$;

-- ---------------------------------------------------------------------------
-- Przeniesienie terminu (SPEC.md: "propozycja nowego slotu, korepetytor akceptuje")
-- ---------------------------------------------------------------------------

create type public.reschedule_status as enum ('pending', 'accepted', 'declined', 'cancelled');

create table public.lesson_reschedule_requests (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  new_starts_at timestamptz not null,
  message text check (char_length(message) <= 500),
  status public.reschedule_status not null default 'pending',
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

-- najwyżej jedna oczekująca prośba na lekcję
create unique index reschedule_one_pending on public.lesson_reschedule_requests (lesson_id) where status = 'pending';

alter table public.lesson_reschedule_requests enable row level security;
grant select on public.lesson_reschedule_requests to authenticated;
create policy reschedule_select on public.lesson_reschedule_requests for select to authenticated
  using (public.can_view_lesson(lesson_id) or public.is_admin());

create function public.request_reschedule(p_lesson_id uuid, p_actor_id uuid, p_new_starts_at timestamptz, p_message text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
  v_id uuid;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id for update;
  if not found then raise exception 'lesson_not_found' using errcode = 'P0002'; end if;
  if not exists (
    select 1 from public.students s where s.id = v_lesson.student_id and s.parent_id = p_actor_id
  ) then
    raise exception 'not_lesson_payer' using errcode = '42501';
  end if;
  if v_lesson.status <> 'confirmed' or v_lesson.starts_at <= now() then
    raise exception 'lesson_not_reschedulable' using errcode = '22023';
  end if;
  if p_new_starts_at <= now() then raise exception 'start_in_past' using errcode = '22023'; end if;

  insert into public.lesson_reschedule_requests (lesson_id, requested_by, new_starts_at, message)
  values (p_lesson_id, p_actor_id, p_new_starts_at, nullif(trim(p_message), ''))
  returning id into v_id;
  return v_id;
end;
$$;

-- Akceptacja przenosi lekcję; constraint lessons_no_overlap odrzuci zajęty termin (23P01).
create function public.decide_reschedule(p_request_id uuid, p_actor_id uuid, p_accept boolean)
returns public.lessons
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.lesson_reschedule_requests;
  v_lesson public.lessons;
begin
  select * into v_request from public.lesson_reschedule_requests where id = p_request_id for update;
  if not found or v_request.status <> 'pending' then raise exception 'request_not_pending' using errcode = '22023'; end if;
  select * into v_lesson from public.lessons where id = v_request.lesson_id for update;
  if v_lesson.tutor_id <> p_actor_id then raise exception 'not_lesson_tutor' using errcode = '42501'; end if;

  if p_accept then
    if v_lesson.status <> 'confirmed' then raise exception 'lesson_not_reschedulable' using errcode = '22023'; end if;
    if v_request.new_starts_at <= now() then raise exception 'start_in_past' using errcode = '22023'; end if;
    update public.lessons
    set starts_at = v_request.new_starts_at,
        ends_at = v_request.new_starts_at + (v_lesson.ends_at - v_lesson.starts_at)
    where id = v_lesson.id
    returning * into v_lesson;
    insert into public.lesson_events (lesson_id, actor_id, from_status, to_status, reason)
    values (v_lesson.id, p_actor_id, v_lesson.status, v_lesson.status, 'rescheduled');
  end if;

  update public.lesson_reschedule_requests
  set status = case when p_accept then 'accepted' else 'declined' end::public.reschedule_status, decided_at = now()
  where id = p_request_id;
  return v_lesson;
end;
$$;

-- ---------------------------------------------------------------------------
-- Uprawnienia: wszystko tylko dla serwera
-- ---------------------------------------------------------------------------

grant execute on function
  public.setting_int(text, integer),
  public.cancel_lesson(uuid, uuid, text, text, text),
  public.mark_lesson_outcome(uuid, uuid, public.completion_reason),
  public.auto_complete_lessons(),
  public.open_dispute(uuid, uuid, text, text),
  public.resolve_dispute(uuid, uuid, text, integer, text, integer, text),
  public.payouts_due(integer),
  public.record_payout(uuid, text, integer),
  public.request_reschedule(uuid, uuid, timestamptz, text),
  public.decide_reschedule(uuid, uuid, boolean)
to service_role;

-- ---------------------------------------------------------------------------
-- Harmonogram (pg_cron) — zadania czysto bazodanowe, bez aplikacji.
-- Wypłaty wymagają Stripe → endpoint /api/cron/release-payouts (harmonogram przy wdrożeniu, M8).
-- W środowisku bez pg_cron (testy PGlite) pomijamy.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('korki-expire-holds', '*/5 * * * *', 'select public.expire_stale_holds()');
    perform cron.schedule('korki-auto-complete', '*/15 * * * *', 'select public.auto_complete_lessons()');
  end if;
end;
$$;
