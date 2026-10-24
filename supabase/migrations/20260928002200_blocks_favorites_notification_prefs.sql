-- Blokowanie w czacie (wymóg App Store dla treści od użytkowników), ulubieni korepetytorzy
-- i ustawienia powiadomień (push / e-mail według kategorii).

-- ---------------------------------------------------------------------------
-- Blokady: zablokowana para nie może do siebie pisać (sprawdza post_message).
-- Zablokować można tylko kogoś, z kim ma się rozmowę.
-- ---------------------------------------------------------------------------

create table public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index user_blocks_blocked_idx on public.user_blocks (blocked_id);

alter table public.user_blocks enable row level security;
grant select, insert, delete on public.user_blocks to authenticated;

create policy user_blocks_select_own on public.user_blocks for select to authenticated
  using (blocker_id = auth.uid());
create policy user_blocks_insert_own on public.user_blocks for insert to authenticated
  with check (
    blocker_id = auth.uid()
    and exists (
      select 1 from public.conversations c
      where (c.tutor_id = auth.uid() and c.parent_id = blocked_id) or (c.parent_id = auth.uid() and c.tutor_id = blocked_id)
    )
  );
create policy user_blocks_delete_own on public.user_blocks for delete to authenticated
  using (blocker_id = auth.uid());

create or replace function public.post_message(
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

  if exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = v_conv.tutor_id and b.blocked_id = v_conv.parent_id)
       or (b.blocker_id = v_conv.parent_id and b.blocked_id = v_conv.tutor_id)
  ) then
    raise exception 'blocked' using errcode = '42501';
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
-- Ulubieni korepetytorzy (serduszko u rodzica / ucznia 18+).
-- ---------------------------------------------------------------------------

create table public.favorite_tutors (
  user_id uuid not null references public.profiles (id) on delete cascade,
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, tutor_id)
);

alter table public.favorite_tutors enable row level security;
grant select, insert, delete on public.favorite_tutors to authenticated;

create policy favorite_tutors_select_own on public.favorite_tutors for select to authenticated
  using (user_id = auth.uid());
create policy favorite_tutors_insert_own on public.favorite_tutors for insert to authenticated
  with check (user_id = auth.uid());
create policy favorite_tutors_delete_own on public.favorite_tutors for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Ustawienia powiadomień: {"messages": {"push": false, "email": true}, ...}; brak klucza = włączone.
-- Kategorie i to, czego nie da się wyłączyć: src/lib/notifications/categories.ts.
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column notification_prefs jsonb not null default '{}'::jsonb
    check (jsonb_typeof(notification_prefs) = 'object' and pg_column_size(notification_prefs) < 4000);

grant update (notification_prefs) on public.profiles to authenticated;
