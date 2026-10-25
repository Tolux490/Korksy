-- Własny link korepetytora do lekcji online (stały pokój Zoom / Google Meet / Teams / Whereby / Jitsi).
-- Gdy jest ustawiony, lekcje online korepetytora prowadzą do niego zamiast do wygenerowanego pokoju Jitsi.
-- Link widzą tylko uczestnicy opłaconej lekcji (lessons.meeting_url), nie ma go w publicznym profilu (public_tutors).

alter table public.tutors
  add column meeting_link text
    check (
      char_length(meeting_link) <= 300
      and meeting_link ~ '^https://([a-z0-9-]+\.)*(zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|whereby\.com|meet\.jit\.si)(/[^\s<>"]*)?$'
    );

comment on column public.tutors.meeting_link is 'Własny link do lekcji online (tylko znani dostawcy wideo); null = pokój Jitsi generowany dla każdej lekcji';

grant update (meeting_link) on public.tutors to authenticated;

-- Lekcja online dostaje link korepetytora w chwili, gdy dostaje adres pokoju (potwierdzenie płatności).
create function public.apply_tutor_meeting_link() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link text;
begin
  if new.mode = 'online' and new.meeting_url is not null then
    select meeting_link into v_link from public.tutors where id = new.tutor_id;
    if v_link is not null then
      new.meeting_url := v_link;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.apply_tutor_meeting_link() from public, anon, authenticated;

create trigger apply_tutor_meeting_link
  before insert or update of meeting_url, mode on public.lessons
  for each row execute function public.apply_tutor_meeting_link();

-- Zmiana linku obejmuje też już opłacone nadchodzące lekcje; usunięcie linku wraca do osobnych pokoi Jitsi.
create function public.sync_tutor_meeting_link() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.meeting_link is not null then
    update public.lessons
    set meeting_url = new.meeting_link
    where tutor_id = new.id and mode = 'online' and meeting_url is not null
      and status in ('held', 'scheduled', 'confirmed') and ends_at > now();
  elsif old.meeting_link is not null then
    update public.lessons
    set meeting_url = 'https://meet.jit.si/korki-' || replace(gen_random_uuid()::text, '-', '')
    where tutor_id = new.id and mode = 'online' and meeting_url = old.meeting_link
      and status in ('held', 'scheduled', 'confirmed') and ends_at > now();
  end if;
  return new;
end;
$$;

revoke execute on function public.sync_tutor_meeting_link() from public, anon, authenticated;

create trigger sync_tutor_meeting_link
  after update of meeting_link on public.tutors
  for each row when (old.meeting_link is distinct from new.meeting_link)
  execute function public.sync_tutor_meeting_link();
