-- Korkuj M1: Row Level Security i uprawnienia (SPEC.md "Row Level Security").
--
-- Zasada: Supabase domyślnie daje anon/authenticated ALL na nowych tabelach.
-- Odbieramy to i nadajemy tylko to, czego potrzebuje klient. Kwoty i statusy
-- zmienia wyłącznie serwer (service role omija RLS). Kolumny, których użytkownik
-- nie może zmieniać we własnym wierszu (np. tutors.status, profiles.role),
-- chronią granty kolumnowe.
--
-- KAŻDA kolejna migracja tworząca tabelę musi: włączyć RLS, nadać granty jawnie
-- (domyślne są odebrane poniżej) i dodać polityki.

-- ---------------------------------------------------------------------------
-- Domyślne uprawnienia: nic dla anon/authenticated bez jawnego grantu
-- ---------------------------------------------------------------------------

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS na każdej tabeli
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.tutors enable row level security;
alter table public.subjects enable row level security;
alter table public.tutor_offerings enable row level security;
alter table public.availability_rules enable row level security;
alter table public.availability_exceptions enable row level security;
alter table public.invites enable row level security;
alter table public.tutor_students enable row level security;
alter table public.bookings enable row level security;
alter table public.package_purchases enable row level security;
alter table public.payments enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_events enable row level security;
alter table public.refunds enable row level security;
alter table public.transfers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.disputes enable row level security;
alter table public.reviews enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.lesson_notes enable row level security;
alter table public.lesson_private_notes enable row level security;
alter table public.verifications enable row level security;
alter table public.notifications enable row level security;
alter table public.settings enable row level security;
alter table public.stripe_events enable row level security;

-- ---------------------------------------------------------------------------
-- Funkcje wołane w politykach muszą być wykonywalne przez klienta.
-- transition_lesson i funkcje triggerów — tylko serwer.
-- ---------------------------------------------------------------------------

grant execute on function
  public.current_user_role(),
  public.is_admin(),
  public.is_payer_of_student(uuid),
  public.is_student_user(uuid),
  public.tutor_has_student(uuid),
  public.is_active_tutor(uuid),
  public.can_view_lesson(uuid),
  public.is_lesson_tutor(uuid)
to anon, authenticated;

grant execute on function
  public.transition_lesson(uuid, public.lesson_status, uuid, text, public.completion_reason, boolean),
  public.lesson_transition_allowed(public.lesson_status, public.lesson_status)
to service_role;

-- ---------------------------------------------------------------------------
-- Publiczny widok korepetytorów (bez adresu, Stripe, dokładnej lokalizacji)
-- ---------------------------------------------------------------------------

-- Celowo bez security_invoker: widok czyta tutors z uprawnieniami właściciela,
-- a sam ogranicza wiersze (tylko active) i kolumny (tylko publiczne).
create view public.public_tutors
with (security_barrier = true)
as
select
  t.id,
  t.slug,
  t.display_name,
  t.bio,
  t.education,
  t.experience,
  t.video_url,
  t.photo_url,
  t.city,
  t.district,
  round(t.lat::numeric, 2)::double precision as lat_approx,
  round(t.lng::numeric, 2)::double precision as lng_approx,
  t.travel_radius_km,
  t.plan,
  t.payouts_enabled,
  t.cancellation_window_h,
  t.trial_price_pct,
  t.rank_score,
  t.rating_avg,
  t.rating_count,
  t.is_verified,
  t.is_super,
  t.vacation_mode,
  t.created_at
from public.tutors t
where t.status = 'active';

grant select on public.public_tutors to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Granty tabelowe i kolumnowe
-- ---------------------------------------------------------------------------

grant select on public.subjects, public.settings, public.tutor_offerings, public.reviews to anon, authenticated;

grant select on
  public.profiles, public.students, public.tutors, public.availability_rules,
  public.availability_exceptions, public.invites, public.tutor_students, public.bookings,
  public.package_purchases, public.payments, public.lessons, public.lesson_events,
  public.refunds, public.transfers, public.subscriptions, public.disputes,
  public.conversations, public.messages, public.lesson_notes, public.lesson_private_notes,
  public.verifications, public.notifications
to authenticated;

grant update (full_name, phone, city, marketing_consent) on public.profiles to authenticated;

grant insert (parent_id, first_name, level, goals, notes) on public.students to authenticated;
grant update (first_name, level, goals, notes) on public.students to authenticated;
grant delete on public.students to authenticated;

grant update (
  bio, education, experience, video_url, photo_url, city, district, lat, lng,
  travel_radius_km, address, cancellation_window_h, buffer_min, min_notice_h,
  max_horizon_days, slot_step_min, auto_accept, trial_price_pct, vacation_mode
) on public.tutors to authenticated;

grant insert, update, delete on public.tutor_offerings to authenticated;
grant insert, update, delete on public.availability_rules to authenticated;
grant insert, update, delete on public.availability_exceptions to authenticated;
grant insert (tutor_id, code, email), delete on public.invites to authenticated;
grant insert (lesson_id, topic, went_well, to_improve, homework, progress) on public.lesson_notes to authenticated;
grant update (topic, went_well, to_improve, homework, progress) on public.lesson_notes to authenticated;
grant insert, update, delete on public.lesson_private_notes to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- Polityki
-- ---------------------------------------------------------------------------

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- students: płacący zarządza, konto ucznia i jego korepetytor widzą
create policy students_select on public.students for select to authenticated
  using (
    parent_id = (select auth.uid())
    or user_id = (select auth.uid())
    or public.tutor_has_student(id)
    or public.is_admin()
  );
create policy students_insert on public.students for insert to authenticated
  with check (
    parent_id = (select auth.uid())
    and public.current_user_role() in ('parent', 'adult_student')
  );
create policy students_update on public.students for update to authenticated
  using (parent_id = (select auth.uid())) with check (parent_id = (select auth.uid()));
create policy students_delete on public.students for delete to authenticated
  using (parent_id = (select auth.uid()));

-- tutors: pełny wiersz tylko właściciel i admin; publicznie przez public_tutors
create policy tutors_select on public.tutors for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy tutors_update_own on public.tutors for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- subjects, settings: publiczne do odczytu
create policy subjects_select on public.subjects for select to anon, authenticated using (true);
create policy settings_select on public.settings for select to anon, authenticated using (true);

-- tutor_offerings
create policy tutor_offerings_select on public.tutor_offerings for select to anon, authenticated
  using (public.is_active_tutor(tutor_id) or tutor_id = (select auth.uid()) or public.is_admin());
create policy tutor_offerings_insert on public.tutor_offerings for insert to authenticated
  with check (tutor_id = (select auth.uid()));
create policy tutor_offerings_update on public.tutor_offerings for update to authenticated
  using (tutor_id = (select auth.uid())) with check (tutor_id = (select auth.uid()));
create policy tutor_offerings_delete on public.tutor_offerings for delete to authenticated
  using (tutor_id = (select auth.uid()));

-- dostępność: tylko korepetytor (wolne sloty publicznie liczy serwer)
create policy availability_rules_select on public.availability_rules for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_admin());
create policy availability_rules_insert on public.availability_rules for insert to authenticated
  with check (tutor_id = (select auth.uid()));
create policy availability_rules_update on public.availability_rules for update to authenticated
  using (tutor_id = (select auth.uid())) with check (tutor_id = (select auth.uid()));
create policy availability_rules_delete on public.availability_rules for delete to authenticated
  using (tutor_id = (select auth.uid()));

create policy availability_exceptions_select on public.availability_exceptions for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_admin());
create policy availability_exceptions_insert on public.availability_exceptions for insert to authenticated
  with check (tutor_id = (select auth.uid()));
create policy availability_exceptions_update on public.availability_exceptions for update to authenticated
  using (tutor_id = (select auth.uid())) with check (tutor_id = (select auth.uid()));
create policy availability_exceptions_delete on public.availability_exceptions for delete to authenticated
  using (tutor_id = (select auth.uid()));

-- invites
create policy invites_select on public.invites for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_admin());
create policy invites_insert on public.invites for insert to authenticated
  with check (tutor_id = (select auth.uid()) and public.current_user_role() = 'tutor');
create policy invites_delete on public.invites for delete to authenticated
  using (tutor_id = (select auth.uid()) and used_at is null);

-- tutor_students (zapis tylko serwer: źródło decyduje o prowizji)
create policy tutor_students_select on public.tutor_students for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_payer_of_student(student_id) or public.is_admin());

-- bookings, lessons, pakiety: odczyt dla stron, zapis tylko serwer
create policy bookings_select on public.bookings for select to authenticated
  using (payer_id = (select auth.uid()) or tutor_id = (select auth.uid()) or public.is_admin());

create policy lessons_select on public.lessons for select to authenticated
  using (
    tutor_id = (select auth.uid())
    or public.is_payer_of_student(student_id)
    or public.is_student_user(student_id)
    or public.is_admin()
  );

create policy lesson_events_select on public.lesson_events for select to authenticated
  using (public.can_view_lesson(lesson_id) or public.is_admin());

create policy package_purchases_select on public.package_purchases for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_payer_of_student(student_id) or public.is_admin());

-- płatności i pieniądze
create policy payments_select on public.payments for select to authenticated
  using (payer_id = (select auth.uid()) or public.is_admin());

create policy refunds_select on public.refunds for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.payments p where p.id = payment_id and p.payer_id = (select auth.uid()))
  );

create policy transfers_select on public.transfers for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_admin());

create policy subscriptions_select on public.subscriptions for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_admin());

create policy disputes_select on public.disputes for select to authenticated
  using (opened_by = (select auth.uid()) or public.is_lesson_tutor(lesson_id) or public.is_admin());

-- opinie: nieukryte publicznie; zapis tylko serwer (weryfikacja odbytej lekcji)
create policy reviews_select on public.reviews for select to anon, authenticated
  using (not is_hidden or author_id = (select auth.uid()) or public.is_admin());

-- czat: odczyt uczestników; zapis przez serwer (maskowanie kontaktów)
create policy conversations_select on public.conversations for select to authenticated
  using (tutor_id = (select auth.uid()) or parent_id = (select auth.uid()) or public.is_admin());

create policy messages_select on public.messages for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.tutor_id = (select auth.uid()) or c.parent_id = (select auth.uid()))
    )
  );

-- notatki z lekcji
create policy lesson_notes_select on public.lesson_notes for select to authenticated
  using (public.can_view_lesson(lesson_id) or public.is_admin());
create policy lesson_notes_insert on public.lesson_notes for insert to authenticated
  with check (public.is_lesson_tutor(lesson_id));
create policy lesson_notes_update on public.lesson_notes for update to authenticated
  using (public.is_lesson_tutor(lesson_id)) with check (public.is_lesson_tutor(lesson_id));

create policy lesson_private_notes_all on public.lesson_private_notes for all to authenticated
  using (tutor_id = (select auth.uid()))
  with check (tutor_id = (select auth.uid()) and public.is_lesson_tutor(lesson_id));

-- weryfikacja: korepetytor widzi swój status, zapis tylko admin przez serwer
create policy verifications_select on public.verifications for select to authenticated
  using (tutor_id = (select auth.uid()) or public.is_admin());

-- powiadomienia
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- stripe_events: brak polityk = brak dostępu poza service role
