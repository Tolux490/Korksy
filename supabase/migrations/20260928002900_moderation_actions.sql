-- Decyzje moderacji w czacie (panel admina): usunięcie treści wiadomości i zamknięcie rozmowy.
-- Zapisy robi tylko serwer (service role); oryginalna treść usuniętej wiadomości zostaje w admin_audit_log.

alter table public.messages
  add column removed_at timestamptz;

comment on column public.messages.removed_at is 'Treść usunięta przez moderację (body zastąpione komunikatem, oryginał w admin_audit_log)';

alter table public.conversations
  add column closed_at timestamptz,
  add column closed_reason text check (char_length(closed_reason) <= 300);

comment on column public.conversations.closed_at is 'Rozmowa zamknięta przez moderację: nikt nie może w niej pisać';

-- Zamknięta rozmowa: żadnych nowych wiadomości (niezależnie od tego, która funkcja je zapisuje).
create function public.guard_closed_conversation() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.conversations where id = new.conversation_id and closed_at is not null) then
    raise exception 'conversation_closed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_closed_conversation() from public, anon, authenticated;

create trigger guard_closed_conversation
  before insert on public.messages
  for each row execute function public.guard_closed_conversation();
