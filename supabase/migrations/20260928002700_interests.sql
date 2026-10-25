-- Przedmioty, które interesują rodzica / ucznia 18+ (wybór przy rejestracji, zmiana w ustawieniach).
-- Aplikacja pokazuje je na początku ekranu głównego i wyszukiwarki; bez wyboru: najpopularniejsze przedmioty.

alter table public.subjects
  add column popularity smallint not null default 0;

comment on column public.subjects.popularity is 'Kolejność na listach (większa = wyżej): jak często szuka się korepetycji z przedmiotu';

update public.subjects s
set popularity = v.p
from (values
  ('matematyka', 100), ('angielski', 95), ('polski', 90), ('chemia', 80), ('fizyka', 75), ('biologia', 70),
  ('niemiecki', 65), ('informatyka', 60), ('historia', 50), ('geografia', 45), ('hiszpanski', 40)
) as v (slug, p)
where s.slug = v.slug;

alter table public.profiles
  add column interest_subject_ids smallint[] not null default '{}'
    check (cardinality(interest_subject_ids) <= 20);

-- własny wybór (lista id przedmiotów; poprawność id sprawdza API)
grant update (interest_subject_ids) on public.profiles to authenticated;

-- Wybór z formularza rejestracji: raw_user_meta_data.interests = ["matematyka", "angielski"] (slugi).
-- Osobny wyzwalacz po on_auth_user_created (wyzwalacze odpalają się w kolejności nazw), więc profil już istnieje.
create function public.set_signup_interests() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(new.raw_user_meta_data -> 'interests') = 'array' then
    update public.profiles
    set interest_subject_ids = array(
      select s.id from public.subjects s
      where s.slug in (select jsonb_array_elements_text(new.raw_user_meta_data -> 'interests'))
      order by s.popularity desc, s.id
      limit 20
    )
    where id = new.id and role in ('parent', 'adult_student');
  end if;
  return new;
end;
$$;

revoke execute on function public.set_signup_interests() from public, anon, authenticated;

create trigger on_auth_user_created_interests
  after insert on auth.users
  for each row execute function public.set_signup_interests();
