-- Seria co tydzień płatna co tydzień: przy rezerwacji pierwsza lekcja jest held (do zapłaty teraz), kolejne scheduled.
-- Gdy pierwsza płatność przepadnie (rodzic zamknął płatność albo minęło 35 min), wygasały tylko lekcje held,
-- a scheduled zostawały: blokowały grafik korepetytora, a rodzic dostawał przypomnienia o płatności.
-- Teraz cała nieopłacona rezerwacja wygasa razem z kolejnymi tygodniami.

create or replace function public.fail_booking_payment(p_booking_id uuid, p_reason text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_pending boolean;
begin
  select status = 'pending' into v_pending from public.bookings where id = p_booking_id;
  for v_id in
    select id from public.lessons
    where booking_id = p_booking_id
      and (status = 'held' or (status = 'scheduled' and coalesce(v_pending, false)))
    for update
  loop
    perform public.transition_lesson(v_id, 'expired', null, p_reason);
  end loop;
  update public.payments set status = 'failed' where booking_id = p_booking_id and status = 'pending';
  update public.bookings set status = 'expired' where id = p_booking_id and status = 'pending';
end;
$$;

create or replace function public.expire_stale_holds(p_tutor_id uuid default null) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select id from public.lessons
    where status = 'held' and hold_expires_at < now()
      and (p_tutor_id is null or tutor_id = p_tutor_id)
    for update skip locked
  loop
    perform public.transition_lesson(v_id, 'expired', null, 'hold_expired');
    v_count := v_count + 1;
  end loop;

  -- nieopłacona rezerwacja (nic held ani opłaconego): kolejne tygodnie serii też wygasają
  for v_id in
    select l.id from public.lessons l
    join public.bookings b on b.id = l.booking_id
    where l.status = 'scheduled' and b.status = 'pending'
      and (p_tutor_id is null or l.tutor_id = p_tutor_id)
      and not exists (select 1 from public.lessons x where x.booking_id = b.id and x.status in ('held', 'confirmed', 'completed', 'paid_out'))
    for update of l skip locked
  loop
    perform public.transition_lesson(v_id, 'expired', null, 'hold_expired');
  end loop;

  update public.bookings b
  set status = 'expired'
  where b.status = 'pending'
    and exists (select 1 from public.lessons l where l.booking_id = b.id)
    and not exists (select 1 from public.lessons l where l.booking_id = b.id and l.status <> 'expired');

  return v_count;
end;
$$;

-- sprzątanie: kolejne tygodnie rezerwacji, które już wygasły
do $$
declare
  v_id uuid;
begin
  for v_id in
    select l.id from public.lessons l
    join public.bookings b on b.id = l.booking_id
    where l.status = 'scheduled' and b.status = 'expired'
  loop
    perform public.transition_lesson(v_id, 'expired', null, 'hold_expired');
  end loop;
end;
$$;
