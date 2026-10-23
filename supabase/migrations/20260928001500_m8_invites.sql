-- M8: zaproszenie własnego ucznia (SPEC.md "Uczniowie (mini-CRM)" pkt 3): link / QR korki.pl/z/[kod].
-- Uczeń z zaproszenia ma source = 'own' → niższa opłata platformy (settings.fees.free_own).
-- Para znana już z wyszukiwarki (source = 'marketplace') NIE przechodzi na 'own' — inaczej zaproszenie
-- byłoby furtką do obejścia prowizji za ucznia pozyskanego przez platformę.

create function public.accept_invite(p_code text, p_payer_id uuid, p_student_id uuid)
returns table (tutor_id uuid, outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.invites;
  v_source public.student_source;
begin
  select * into v_invite from public.invites i where i.code = p_code for update;
  if not found then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
  if v_invite.used_at is not null and v_invite.used_by is distinct from p_payer_id then
    raise exception 'invite_used' using errcode = '22023';
  end if;
  if v_invite.tutor_id = p_payer_id then
    raise exception 'own_invite' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p where p.id = p_payer_id and p.role in ('parent', 'adult_student') and not p.is_suspended
  ) then
    raise exception 'payer_not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.students s where s.id = p_student_id and s.parent_id = p_payer_id) then
    raise exception 'not_payer_of_student' using errcode = '42501';
  end if;

  select ts.source into v_source
  from public.tutor_students ts
  where ts.tutor_id = v_invite.tutor_id and ts.student_id = p_student_id;

  if not found then
    insert into public.tutor_students (tutor_id, student_id, source, invite_id)
    values (v_invite.tutor_id, p_student_id, 'own', v_invite.id);
    update public.invites set used_by = p_payer_id, used_at = now() where id = v_invite.id;
    v_source := 'own';
  end if;

  tutor_id := v_invite.tutor_id;
  outcome := v_source::text;
  return next;
end;
$$;

grant execute on function public.accept_invite(text, uuid, uuid) to service_role;
