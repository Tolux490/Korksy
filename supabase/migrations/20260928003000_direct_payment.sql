-- Tryb testowy bez płatności w aplikacji (settings.online_payments = false): rodzic rezerwuje termin,
-- a za lekcję płaci korepetytorowi bezpośrednio (gotówka, BLIK, przelew). Platforma nie pobiera
-- pieniędzy ani prowizji, więc nie ma zwrotów, wypłat ani sporów o pieniądze. Lekcja ma prawdziwą cenę
-- (widoczną dla obu stron i w zarobkach korepetytora), platform_fee = 0, tutor_net = cena.

alter table public.bookings add column pay_direct boolean not null default false;

comment on column public.bookings.pay_direct is
  'Płatność bezpośrednio u korepetytora, poza aplikacją (tryb bez płatności online): bez Stripe, zwrotów i wypłat';

insert into public.settings (key, value, description) values
  ('online_payments', 'true'::jsonb,
   'true = rezerwacje płatne w aplikacji (Stripe); false = tryb testowy: tylko pojedyncze lekcje, rodzic płaci korepetytorowi bezpośrednio, bez prowizji')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Rezerwacja z płatnością u korepetytora: te same sprawdzenia co create_booking_hold
-- (oferta, rodzic, dziecko, forma, długość, kolizja terminu), potem od razu confirmed.
-- ---------------------------------------------------------------------------

create function public.create_direct_booking(
  p_payer_id uuid,
  p_student_id uuid,
  p_offering_id uuid,
  p_type public.booking_type,
  p_starts_at timestamptz,
  p_duration_min smallint,
  p_mode public.lesson_mode,
  p_notes text,
  p_address text,
  p_price integer
)
returns table (booking_id uuid, lesson_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_hold record;
  v_booking public.bookings;
begin
  if p_price <= 0 then raise exception 'direct_payment_needs_price' using errcode = '22023'; end if;

  -- blokada jak przy płatności online (wszystkie walidacje i constraint kolizji), bez prowizji
  select * into v_hold from public.create_booking_hold(
    p_payer_id, p_student_id, p_offering_id, p_type, p_starts_at, p_duration_min, p_mode,
    p_notes, p_address, p_price, 0, p_price, 35, false
  );

  -- nie ma płatności w aplikacji: usuwamy oczekującą płatność, lekcja od razu potwierdzona
  update public.lessons set payment_id = null where id = v_hold.lesson_id;
  delete from public.payments where id = v_hold.payment_id;
  update public.bookings set pay_direct = true, status = 'confirmed' where id = v_hold.booking_id
  returning * into v_booking;

  perform public.transition_lesson(v_hold.lesson_id, 'confirmed', p_payer_id, 'direct_payment_booking');
  update public.lessons set hold_expires_at = null where id = v_hold.lesson_id;
  perform public.finalize_confirmed_lesson(v_hold.lesson_id);

  -- strony muszą się umówić na płatność, więc kontakt odblokowany jak po opłaceniu
  update public.conversations set contact_unlocked = true
  where tutor_id = v_booking.tutor_id and parent_id = v_booking.payer_id;

  booking_id := v_hold.booking_id;
  lesson_id := v_hold.lesson_id;
  return next;
end;
$$;

grant execute on function
  public.create_direct_booking(uuid, uuid, uuid, public.booking_type, timestamptz, smallint, public.lesson_mode, text, text, integer)
to service_role;

-- ---------------------------------------------------------------------------
-- Wypłata: lekcja płacona u korepetytora nie ma czego przelewać (kwota 0, gotowa od razu),
-- record_payout tylko zamyka ją jako rozliczoną.
-- ---------------------------------------------------------------------------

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
  select l.id, l.tutor_id, t.stripe_account_id,
         case when b.pay_direct then 0 else coalesce(l.tutor_net, 0) end,
         p.stripe_charge_id, l.booking_id,
         b.pay_direct
         or (coalesce(l.tutor_net, 0) = 0)
         or (t.payouts_enabled and t.stripe_account_id is not null and (p.stripe_charge_id is not null or p.method = 'wallet'))
  from public.lessons l
  join public.tutors t on t.id = l.tutor_id
  join public.bookings b on b.id = l.booking_id
  left join public.payments p on p.id = l.payment_id
  where l.status = 'completed'
    and l.ends_at + make_interval(hours => public.setting_int('dispute_window_h', 48)) < now()
    and not exists (select 1 from public.disputes d where d.lesson_id = l.id and d.status = 'open')
  order by l.ends_at
  limit p_limit;
$$;

-- ---------------------------------------------------------------------------
-- Spór dotyczy pieniędzy w aplikacji; przy płatności u korepetytora nie ma czego zwracać.
-- ---------------------------------------------------------------------------

create or replace function public.open_dispute(p_lesson_id uuid, p_actor_id uuid, p_reason text, p_description text)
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
  if exists (select 1 from public.bookings b where b.id = v_lesson.booking_id and b.pay_direct) then
    raise exception 'direct_payment_not_disputable' using errcode = '22023';
  end if;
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
