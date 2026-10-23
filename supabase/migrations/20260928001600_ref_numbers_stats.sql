-- Czytelne numery do obsługi zgłoszeń: L-1001 (lekcja), P-1001 (płatność), S-1001 (spór),
-- Z-1001 (zwrot), W-1001 (wypłata). UUID zostają kluczami; numer służy ludziom (admin, rodzic przy kontakcie).
-- Identity wypełnia istniejące wiersze przy dodaniu kolumny.

alter table public.lessons add column number bigint generated always as identity (start with 1001);
alter table public.payments add column number bigint generated always as identity (start with 1001);
alter table public.disputes add column number bigint generated always as identity (start with 1001);
alter table public.refunds add column number bigint generated always as identity (start with 1001);
alter table public.transfers add column number bigint generated always as identity (start with 1001);

create unique index lessons_number_key on public.lessons (number);
create unique index payments_number_key on public.payments (number);
create unique index disputes_number_key on public.disputes (number);
create unique index refunds_number_key on public.refunds (number);
create unique index transfers_number_key on public.transfers (number);

-- ---------------------------------------------------------------------------
-- Statystyki pieniędzy liczone „kohortą płatności”: dla wpłat z okresu porównujemy prowizję z ich lekcji
-- (odbytych i jeszcze przed nami) z kosztem Stripe tych wpłat. Wcześniej prowizja liczyła się tylko z lekcji
-- odbytych, a koszt Stripe od razu od każdej wpłaty — przez to wynik wyglądał na ujemny.
-- Stripe nie oddaje opłaty przy zwrocie, więc koszt zwróconych wpłat pokazujemy osobno jako stratę.
-- Abonamenty Pro liczymy z prawdziwych subskrypcji (tabela subscriptions), nie z tutors.plan.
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
  v_pro_price bigint := coalesce((select (value #>> '{}')::bigint from public.settings where key = 'pro_monthly_price_grosze'), 9900);
  v_paid bigint;
  v_payments bigint;
  v_stripe_cost bigint;
  v_stripe_cost_refunded bigint;
  v_refunds bigint;
  v_fee_earned bigint;
  v_fee_upcoming bigint;
  v_fee_period bigint;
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
  -- wpłaty z okresu i szacowany koszt Stripe każdej z nich
  with p as (
    select id, amount, status,
           round(amount * (v_fee ->> 'rate_bps')::numeric / 10000) + (v_fee ->> 'fixed_grosze')::int as cost
    from public.payments
    where status in ('succeeded', 'partially_refunded', 'refunded') and created_at >= p_from and created_at < p_to
  )
  select coalesce(sum(amount), 0), count(*), coalesce(sum(cost), 0), coalesce(sum(cost) filter (where status = 'refunded'), 0)
  into v_paid, v_payments, v_stripe_cost, v_stripe_cost_refunded
  from p;

  select coalesce(sum(amount), 0) into v_refunds
  from public.refunds where created_at >= p_from and created_at < p_to;

  -- prowizja z lekcji opłaconych wpłatami z okresu: już odbytych i tych, które dopiero będą
  select coalesce(sum(l.platform_fee) filter (where l.status in ('completed', 'paid_out')), 0),
         coalesce(sum(l.platform_fee) filter (where l.status in ('confirmed', 'disputed')), 0)
  into v_fee_earned, v_fee_upcoming
  from public.lessons l
  join public.payments p on p.id = l.payment_id
  where p.status in ('succeeded', 'partially_refunded') and p.created_at >= p_from and p.created_at < p_to;

  -- lekcje odbyte w okresie (niezależnie od daty wpłaty) — do kafelka „dla korepetytorów”
  select coalesce(sum(platform_fee), 0), coalesce(sum(tutor_net), 0)
  into v_fee_period, v_tutor_net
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

  return jsonb_build_object(
    'gmv', v_paid - v_refunds,
    'paid', v_paid,
    'payments', v_payments,
    'refunds', v_refunds,
    'fee_earned', v_fee_earned,
    'fee_upcoming', v_fee_upcoming,
    'platform_fee', v_fee_earned + v_fee_upcoming,
    'fee_period', v_fee_period,
    'tutor_net', v_tutor_net,
    'stripe_cost_estimate', v_stripe_cost,
    'stripe_cost_refunded', v_stripe_cost_refunded,
    'platform_revenue', v_fee_earned + v_fee_upcoming - v_stripe_cost,
    'pro_subscriptions', v_pro,
    'pro_mrr', v_pro * v_pro_price,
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
