-- Imię rodzica w czacie korepetytora. Profil rodzica nie jest dla korepetytora widoczny (RLS),
-- więc zwracamy tylko pierwsze słowo imienia i tylko dla własnych rozmów korepetytora.
create function public.conversation_partner_names()
returns table (conversation_id uuid, parent_id uuid, first_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.parent_id, coalesce(nullif(split_part(p.full_name, ' ', 1), ''), 'Rodzic')
  from public.conversations c
  join public.profiles p on p.id = c.parent_id
  where c.tutor_id = (select auth.uid());
$$;

grant execute on function public.conversation_partner_names() to authenticated;
