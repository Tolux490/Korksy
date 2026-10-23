-- Nowy cennik i saldo w aplikacji.
--
-- Cennik (settings.fees): Pro rozbity na dwie stawki.
--   free_marketplace 15%        free_own 5% + 1 zł
--   pro_marketplace   8%        pro_own  1 zł (tylko koszt płatności)      abonament Pro 129 zł / mies.
--
-- Saldo: zwrot za odwołaną lekcję może trafić na saldo (od razu, bez opłaty Stripe za zwrot).
-- Saldem płaci się za pojedynczą lekcję, lekcję próbną i lekcję z serii; saldo można też wypłacić na kartę
-- (zwrot w Stripe z płatności, której lekcje nie są już aktywne). Historia to księga wallet_entries (suma = saldo).

update public.settings
set value = '{
    "free_marketplace": {"rate_bps": 1500, "fixed_grosze": 0},
    "free_own": {"rate_bps": 500, "fixed_grosze": 100},
    "pro_marketplace": {"rate_bps": 800, "fixed_grosze": 0},
    "pro_own": {"rate_bps": 0, "fixed_grosze": 100}
  }'::jsonb,
  description = 'Opłata platformy: round(cena * rate_bps / 10000) + fixed_grosze, nie więcej niż cena. Klucze: free_marketplace, free_own, pro_marketplace, pro_own',
  updated_at = now()
where key = 'fees';

update public.settings set value = '12900'::jsonb, updated_at = now() where key = 'pro_monthly_price_grosze';

create or replace function public.compute_platform_fee(p_price integer, p_plan public.tutor_plan, p_source public.student_source)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_price = 0 then 0 else least(
    p_price,
    round(p_price * (rule ->> 'rate_bps')::numeric / 10000)::integer + (rule ->> 'fixed_grosze')::integer
  ) end
  from (
    select value -> (case when p_plan = 'pro' then 'pro_' else 'free_' end
                     || case when p_source = 'own' then 'own' else 'marketplace' end) as rule
    from public.settings where key = 'fees'
  ) s;
$$;

-- ---------------------------------------------------------------------------
-- Saldo
-- ---------------------------------------------------------------------------

create type public.wallet_entry_kind as enum ('refund_credit', 'lesson_payment', 'cashout', 'adjustment');

create table public.wallet_entries (
  id bigint generated always as identity primary key,
  payer_id uuid not null references public.profiles (id) on delete cascade,
  amount integer not null check (amount <> 0),
  kind public.wallet_entry_kind not null,
  -- uznanie: płatność, z której pochodzą pieniądze; obciążenie: płatność saldem albo zwracana płatność
  source_payment_id uuid references public.payments (id) on delete set null,
  lesson_id uuid references public.lessons (id) on delete set null,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);

create index wallet_entries_payer_idx on public.wallet_entries (payer_id, created_at desc);
-- jedno uznanie za odwołaną lekcję (idempotencja)
create unique index wallet_entries_credit_once on public.wallet_entries (lesson_id) where kind = 'refund_credit';

alter table public.wallet_entries enable row level security;
grant select on public.wallet_entries to authenticated;
create policy wallet_entries_select on public.wallet_entries for select to authenticated
  using (payer_id = (select auth.uid()) or public.is_admin());

create function public.wallet_balance(p_payer_id uuid) returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(amount), 0)::integer from public.wallet_entries where payer_id = p_payer_id;
$$;

-- Uznanie salda za lekcję (odwołanie ze zwrotem albo decyzja w sporze). Idempotentne: drugi raz zwraca 0.
create function public.wallet_credit_lesson(p_lesson_id uuid, p_amount integer, p_note text default null) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.lessons;
  v_payer uuid;
  v_inserted integer;
begin
  select * into v_lesson from public.lessons where id = p_lesson_id;
  if not found then raise exception 'lesson_not_found' using errcode = 'P0002'; end if;
  if v_lesson.payment_id is null or v_lesson.package_purchase_id is not null then
    raise exception 'lesson_not_refundable' using errcode = '22023';
  end if;
  if p_amount <= 0 or p_amount > v_lesson.price then raise exception 'invalid_amount' using errcode = '22023'; end if;
  select payer_id into v_payer from public.payments where id = v_lesson.payment_id and status in ('succeeded', 'partially_refunded');
  if v_payer is null then raise exception 'payment_not_settled' using errcode = '22023'; end if;

  insert into public.wallet_entries (payer_id, amount, kind, source_payment_id, lesson_id, note)
  values (v_payer, p_amount, 'refund_credit', v_lesson.payment_id, p_lesson_id, p_note)
  on conflict (lesson_id) where kind = 'refund_credit' do nothing;
  get diagnostics v_inserted = row_count;
  return case when v_inserted > 0 then p_amount else 0 end;
end;
$$;

-- Zapłata saldem za rezerwację pojedynczej lekcji albo lekcji próbnej (blokada held już istnieje).
create function public.wallet_pay_booking(p_booking_id uuid, p_payer_id uuid)
returns table (lesson_id uuid, outcome text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_booking public.bookings;
  v_payment public.payments;
  v_row record;
begin
  perform pg_advisory_xact_lock(hashtext('wallet:' || p_payer_id::text));
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or v_booking.payer_id <> p_payer_id then raise exception 'not_booking_payer' using errcode = '42501'; end if;
  if v_booking.type not in ('single', 'trial') then raise exception 'wallet_not_allowed' using errcode = '22023'; end if;
  select * into v_payment from public.payments
  where booking_id = p_booking_id and lesson_id is null and status = 'pending' for update;
  if not found then raise exception 'payment_not_pending' using errcode = '22023'; end if;
  if public.wallet_balance(p_payer_id) < v_payment.amount then raise exception 'insufficient_balance' using errcode = '22023'; end if;

  insert into public.wallet_entries (payer_id, amount, kind, source_payment_id, lesson_id)
  select p_payer_id, -v_payment.amount, 'lesson_payment', v_payment.id,
         (select l.id from public.lessons l where l.booking_id = p_booking_id order by l.starts_at limit 1);

  for v_row in select * from public.confirm_booking_payment(p_booking_id, null, null, null, 'wallet', v_payment.amount) loop
    -- termin zajęty w międzyczasie: saldo wraca od razu
    if v_row.outcome = 'conflict' then
      perform public.wallet_credit_lesson(v_row.lesson_id, v_payment.amount, 'Termin zajęty, zwrot na saldo');
    end if;
    lesson_id := v_row.lesson_id;
    outcome := v_row.outcome;
    return next;
  end loop;
end;
$$;

-- Zapłata saldem za lekcję z serii czekającą na płatność (scheduled).
create function public.wallet_pay_lesson(p_lesson_id uuid, p_payer_id uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payer uuid;
  v_payment_id uuid;
  v_amount integer;
  v_outcome text;
begin
  perform pg_advisory_xact_lock(hashtext('wallet:' || p_payer_id::text));
  select b.payer_id into v_payer
  from public.lessons l join public.bookings b on b.id = l.booking_id
  where l.id = p_lesson_id;
  if v_payer is distinct from p_payer_id then raise exception 'not_lesson_payer' using errcode = '42501'; end if;

  v_payment_id := public.create_lesson_payment(p_lesson_id);
  select amount into v_amount from public.payments where id = v_payment_id;
  if public.wallet_balance(p_payer_id) < v_amount then raise exception 'insufficient_balance' using errcode = '22023'; end if;

  insert into public.wallet_entries (payer_id, amount, kind, source_payment_id, lesson_id)
  values (p_payer_id, -v_amount, 'lesson_payment', v_payment_id, p_lesson_id);

  v_outcome := public.confirm_lesson_payment(p_lesson_id, null, null, 'wallet', v_amount, null);
  if v_outcome = 'conflict' then
    -- lekcja nie dostała payment_id, więc zwrot wprost z tej płatności saldem
    insert into public.wallet_entries (payer_id, amount, kind, source_payment_id, lesson_id, note)
    values (p_payer_id, v_amount, 'adjustment', v_payment_id, p_lesson_id, 'Termin zajęty, zwrot na saldo');
  end if;
  return v_outcome;
end;
$$;

-- Płatności kartą/BLIK, z których można oddać saldo: żadna ich lekcja nie jest już aktywna, nie pakiet,
-- zostało coś do zwrotu w Stripe. Najnowsze najpierw.
create function public.wallet_cashout_sources(p_payer_id uuid)
returns table (payment_id uuid, stripe_payment_intent_id text, refundable integer)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.stripe_payment_intent_id,
         (p.amount - coalesce((select sum(r.amount) from public.refunds r where r.payment_id = p.id), 0))::integer
  from public.payments p
  join public.bookings b on b.id = p.booking_id
  where p.payer_id = p_payer_id
    and p.stripe_payment_intent_id is not null
    and p.status in ('succeeded', 'partially_refunded')
    and b.type <> 'package'
    and not exists (
      select 1 from public.lessons l
      where l.payment_id = p.id and l.status in ('held', 'scheduled', 'confirmed', 'completed', 'paid_out', 'disputed')
    )
    and p.amount - coalesce((select sum(r.amount) from public.refunds r where r.payment_id = p.id), 0) > 0
  order by p.created_at desc;
$$;

-- Zapis wypłaty salda po udanym zwrocie w Stripe (idempotentny po stripe_refund_id).
create function public.wallet_record_cashout(p_payer_id uuid, p_payment_id uuid, p_amount integer, p_stripe_refund_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_refunded integer;
begin
  perform pg_advisory_xact_lock(hashtext('wallet:' || p_payer_id::text));
  if exists (select 1 from public.refunds where stripe_refund_id = p_stripe_refund_id) then return; end if;
  select * into v_payment from public.payments where id = p_payment_id and payer_id = p_payer_id for update;
  if not found then raise exception 'payment_not_found' using errcode = 'P0002'; end if;
  if p_amount <= 0 or public.wallet_balance(p_payer_id) < p_amount then raise exception 'insufficient_balance' using errcode = '22023'; end if;

  insert into public.refunds (payment_id, lesson_id, amount, stripe_refund_id, reason)
  values (p_payment_id, null, p_amount, p_stripe_refund_id, 'wallet_cashout');
  insert into public.wallet_entries (payer_id, amount, kind, source_payment_id, note)
  values (p_payer_id, -p_amount, 'cashout', p_payment_id, 'Wypłata salda na kartę / konto');

  select coalesce(sum(amount), 0) into v_refunded from public.refunds where payment_id = p_payment_id;
  update public.payments
  set status = case when v_refunded >= amount then 'refunded'::public.payment_status else 'partially_refunded'::public.payment_status end
  where id = p_payment_id;
end;
$$;

-- Wypłata dla korepetytora: lekcja opłacona saldem nie ma własnego obciążenia karty — przelew idzie z salda platformy.
create or replace function public.payouts_due(p_limit integer default 50)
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
         (coalesce(l.tutor_net, 0) = 0)
         or (t.payouts_enabled and t.stripe_account_id is not null and (p.stripe_charge_id is not null or p.method = 'wallet'))
  from public.lessons l
  join public.tutors t on t.id = l.tutor_id
  left join public.payments p on p.id = l.payment_id
  where l.status = 'completed'
    and l.ends_at + make_interval(hours => public.setting_int('dispute_window_h', 48)) < now()
    and not exists (select 1 from public.disputes d where d.lesson_id = l.id and d.status = 'open')
  order by l.ends_at
  limit p_limit;
$$;

grant execute on function
  public.wallet_balance(uuid),
  public.wallet_credit_lesson(uuid, integer, text),
  public.wallet_pay_booking(uuid, uuid),
  public.wallet_pay_lesson(uuid, uuid),
  public.wallet_cashout_sources(uuid),
  public.wallet_record_cashout(uuid, uuid, integer, text)
to service_role;

-- ---------------------------------------------------------------------------
-- Statystyki: płatność saldem nie kosztuje nic w Stripe; saldo klientów to zobowiązanie platformy.
-- ---------------------------------------------------------------------------

create or replace function public.admin_stats(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_fee jsonb := coalesce((select value from public.settings where key = 'stripe_fee_estimate'),
                          '{"rate_bps": 150, "fixed_grosze": 100}'::jsonb);
  v_pro_price bigint := coalesce((select (value #>> '{}')::bigint from public.settings where key = 'pro_monthly_price_grosze'), 12900);
  v_paid bigint;
  v_payments bigint;
  v_stripe_cost bigint;
  v_stripe_cost_refunded bigint;
  v_refunds bigint;
  v_fee_earned bigint;
  v_fee_upcoming bigint;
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
  v_wallet bigint;
  v_wallet_credits bigint;
begin
  with p as (
    select id, amount, status,
           case when method = 'wallet' then 0
                else round(amount * (v_fee ->> 'rate_bps')::numeric / 10000) + (v_fee ->> 'fixed_grosze')::int end as cost
    from public.payments
    where status in ('succeeded', 'partially_refunded', 'refunded') and created_at >= p_from and created_at < p_to
  )
  select coalesce(sum(amount), 0), count(*), coalesce(sum(cost), 0), coalesce(sum(cost) filter (where status = 'refunded'), 0)
  into v_paid, v_payments, v_stripe_cost, v_stripe_cost_refunded
  from p;

  select coalesce(sum(amount), 0) into v_refunds
  from public.refunds where created_at >= p_from and created_at < p_to;

  select coalesce(sum(l.platform_fee) filter (where l.status in ('completed', 'paid_out')), 0),
         coalesce(sum(l.platform_fee) filter (where l.status in ('confirmed', 'disputed')), 0)
  into v_fee_earned, v_fee_upcoming
  from public.lessons l
  join public.payments p on p.id = l.payment_id
  where p.status in ('succeeded', 'partially_refunded') and p.created_at >= p_from and p.created_at < p_to;

  select coalesce(sum(tutor_net), 0) into v_tutor_net
  from public.lessons
  where status in ('completed', 'paid_out') and starts_at >= p_from and starts_at < p_to;

  select count(*) into v_active_tutors from public.tutors where status = 'active';

  select count(distinct tutor_id), count(distinct student_id)
  into v_tutors_with_lessons, v_students
  from public.lessons
  where status in ('confirmed', 'completed', 'paid_out', 'disputed') and starts_at >= p_from and starts_at < p_to;

  select count(*) filter (where status <> 'expired'), count(*) filter (where status = 'expired')
  into v_booked, v_abandoned
  from public.lessons
  where status <> 'held' and status <> 'scheduled' and created_at >= p_from and created_at < p_to;

  select count(*) into v_cancelled
  from public.lessons
  where status in ('cancelled', 'refunded') and created_at >= p_from and created_at < p_to;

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

  select count(*) into v_pro from public.subscriptions where status in ('active', 'trialing');
  select coalesce(sum(amount), 0) into v_wallet from public.wallet_entries;
  select coalesce(sum(amount), 0) into v_wallet_credits
  from public.wallet_entries where kind = 'refund_credit' and created_at >= p_from and created_at < p_to;

  return jsonb_build_object(
    'gmv', v_paid - v_refunds,
    'paid', v_paid,
    'payments', v_payments,
    'refunds', v_refunds,
    'fee_earned', v_fee_earned,
    'fee_upcoming', v_fee_upcoming,
    'platform_fee', v_fee_earned + v_fee_upcoming,
    'tutor_net', v_tutor_net,
    'stripe_cost_estimate', v_stripe_cost,
    'stripe_cost_refunded', v_stripe_cost_refunded,
    'platform_revenue', v_fee_earned + v_fee_upcoming - v_stripe_cost,
    'pro_subscriptions', v_pro,
    'pro_mrr', v_pro * v_pro_price,
    'wallet_balance_total', v_wallet,
    'wallet_credits', v_wallet_credits,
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
