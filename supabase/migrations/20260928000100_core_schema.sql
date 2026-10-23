-- Korkuj M1: schemat bazowy (SPEC.md, sekcja "Model danych").
-- Kwoty w groszach (integer), czasy w timestamptz (UTC), statusy jako enumy.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Enumy
-- ---------------------------------------------------------------------------

create type public.user_role as enum ('parent', 'adult_student', 'student_minor', 'tutor', 'admin');

create type public.student_level as enum (
  'kl_1_3', 'kl_4_8', 'egzamin_8', 'liceum', 'matura_podst', 'matura_rozsz', 'studia', 'dorosli'
);

create type public.lesson_mode as enum ('online', 'at_tutor', 'at_student');
create type public.tutor_status as enum ('draft', 'pending', 'active', 'suspended');
create type public.tutor_plan as enum ('free', 'pro');
create type public.student_source as enum ('marketplace', 'own');
create type public.availability_exception_type as enum ('blocked', 'extra');
create type public.booking_type as enum ('single', 'trial', 'series', 'package');
create type public.series_payment as enum ('upfront', 'weekly');
create type public.booking_status as enum ('pending', 'confirmed', 'cancelled', 'expired', 'completed');

-- 9 statusów lekcji, tabela w SPEC.md "Cykl życia lekcji".
create type public.lesson_status as enum (
  'held', 'scheduled', 'confirmed', 'expired', 'cancelled', 'completed', 'disputed', 'paid_out', 'refunded'
);

create type public.completion_reason as enum ('attended', 'auto', 'late_cancel', 'student_no_show');
create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'refunded', 'partially_refunded');
create type public.transfer_status as enum ('pending', 'paid', 'reversed', 'failed');
create type public.dispute_status as enum ('open', 'refund', 'partial', 'payout');
create type public.notification_channel as enum ('email', 'push', 'sms', 'in_app');

-- ---------------------------------------------------------------------------
-- Wspólne
-- ---------------------------------------------------------------------------

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Użytkownicy
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'parent',
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text check (char_length(phone) <= 32),
  city text check (char_length(city) <= 80),
  stripe_customer_id text unique,
  is_suspended boolean not null default false,
  marketing_consent boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  -- płacący: rodzic albo sam uczeń dorosły (wtedy parent_id = user_id)
  parent_id uuid not null references public.profiles (id) on delete cascade,
  -- konto logowania ucznia (podgląd dziecka albo uczeń dorosły), opcjonalne
  user_id uuid references public.profiles (id) on delete set null,
  -- dane minimalne dziecka: tylko imię i poziom (SPEC.md "Małoletni")
  first_name text not null check (char_length(first_name) between 1 and 60),
  level public.student_level not null,
  goals text check (char_length(goals) <= 1000),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index students_parent_id_idx on public.students (parent_id);
create index students_user_id_idx on public.students (user_id);

-- ---------------------------------------------------------------------------
-- Korepetytorzy
-- ---------------------------------------------------------------------------

create table public.tutors (
  id uuid primary key references public.profiles (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- "Anna K." — publiczna forma imienia, utrzymywana triggerem z profiles.full_name
  display_name text not null default '',
  bio text check (char_length(bio) <= 4000),
  education text check (char_length(education) <= 1000),
  experience text check (char_length(experience) <= 2000),
  video_url text check (video_url ~ '^https://'),
  photo_url text,
  city text,
  district text,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  travel_radius_km smallint check (travel_radius_km between 0 and 100),
  -- adres lekcji stacjonarnych u korepetytora; widoczny dopiero po opłaceniu
  address text,
  status public.tutor_status not null default 'draft',
  plan public.tutor_plan not null default 'free',
  plan_renews_at timestamptz,
  stripe_account_id text unique,
  payouts_enabled boolean not null default false,
  details_submitted boolean not null default false,
  cancellation_window_h smallint not null default 24 check (cancellation_window_h in (12, 24, 48)),
  buffer_min smallint not null default 0 check (buffer_min in (0, 10, 15, 30)),
  min_notice_h smallint not null default 12 check (min_notice_h between 0 and 168),
  max_horizon_days smallint not null default 56 check (max_horizon_days between 7 and 180),
  slot_step_min smallint not null default 30 check (slot_step_min in (15, 30)),
  auto_accept boolean not null default true,
  trial_price_pct smallint check (trial_price_pct between 0 and 100),
  rank_score real not null default 0,
  rating_avg numeric(3, 2),
  rating_count integer not null default 0,
  cancellation_count integer not null default 0,
  is_verified boolean not null default false,
  is_super boolean not null default false,
  vacation_mode boolean not null default false,
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tutors_search_idx on public.tutors (status, city, district);

create table public.subjects (
  id smallint generated always as identity primary key,
  name text not null unique,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category text not null
);

create table public.tutor_offerings (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  subject_id smallint not null references public.subjects (id),
  levels public.student_level[] not null check (cardinality(levels) > 0),
  modes public.lesson_mode[] not null check (cardinality(modes) > 0),
  price_45 integer check (price_45 > 0),
  price_60 integer check (price_60 > 0),
  price_90 integer check (price_90 > 0),
  package4_discount_pct smallint not null default 5 check (package4_discount_pct between 0 and 50),
  package8_discount_pct smallint not null default 10 check (package8_discount_pct between 0 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tutor_id, subject_id),
  check (coalesce(price_45, price_60, price_90) is not null)
);

create index tutor_offerings_subject_idx on public.tutor_offerings (subject_id);

-- Grafik tygodniowy w czasie Europe/Warsaw. weekday: 1 = poniedziałek ... 7 = niedziela (ISO).
create table public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);

create index availability_rules_tutor_idx on public.availability_rules (tutor_id, weekday);

create table public.availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  date date not null,
  -- dla 'blocked' brak godzin = cały dzień zablokowany
  start_time time,
  end_time time,
  type public.availability_exception_type not null,
  check ((start_time is null and end_time is null and type = 'blocked') or (end_time > start_time))
);

create index availability_exceptions_tutor_idx on public.availability_exceptions (tutor_id, date);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Za-z0-9]{6,16}$'),
  email text,
  created_at timestamptz not null default now(),
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz
);

create table public.tutor_students (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  -- decyduje o prowizji (SPEC.md "Model płatności")
  source public.student_source not null default 'marketplace',
  invite_id uuid references public.invites (id) on delete set null,
  first_paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tutor_id, student_id)
);

create index tutor_students_student_idx on public.tutor_students (student_id);

-- ---------------------------------------------------------------------------
-- Rezerwacje i lekcje
-- ---------------------------------------------------------------------------

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  payer_id uuid not null references public.profiles (id) on delete restrict,
  tutor_id uuid not null references public.tutors (id) on delete restrict,
  student_id uuid not null references public.students (id) on delete restrict,
  offering_id uuid references public.tutor_offerings (id) on delete set null,
  type public.booking_type not null,
  duration_min smallint not null check (duration_min in (45, 60, 90)),
  mode public.lesson_mode not null,
  series_payment public.series_payment,
  notes text check (char_length(notes) <= 2000),
  total_amount integer not null check (total_amount >= 0),
  status public.booking_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((type = 'series') = (series_payment is not null))
);

create index bookings_payer_idx on public.bookings (payer_id);
create index bookings_tutor_idx on public.bookings (tutor_id);

create table public.package_purchases (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete restrict,
  student_id uuid not null references public.students (id) on delete restrict,
  tutor_id uuid not null references public.tutors (id) on delete restrict,
  lessons_total smallint not null check (lessons_total in (4, 8)),
  lessons_used smallint not null default 0,
  valid_until timestamptz not null,
  amount integer not null check (amount >= 0),
  created_at timestamptz not null default now(),
  check (lessons_used between 0 and lessons_total)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id) on delete restrict,
  payer_id uuid not null references public.profiles (id) on delete restrict,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  stripe_charge_id text unique,
  amount integer not null check (amount >= 0),
  method text,
  status public.payment_status not null default 'pending',
  needs_attention boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_booking_idx on public.payments (booking_id);
create index payments_needs_attention_idx on public.payments (needs_attention) where needs_attention;

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  tutor_id uuid not null references public.tutors (id) on delete restrict,
  student_id uuid not null references public.students (id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  mode public.lesson_mode not null,
  address text,
  meeting_url text,
  status public.lesson_status not null,
  completion_reason public.completion_reason,
  hold_expires_at timestamptz,
  price integer not null check (price >= 0),
  platform_fee integer check (platform_fee >= 0),
  tutor_net integer check (tutor_net >= 0),
  package_purchase_id uuid references public.package_purchases (id) on delete restrict,
  payment_id uuid references public.payments (id) on delete restrict,
  transfer_id uuid,
  cancelled_by uuid references public.profiles (id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (platform_fee is null or tutor_net is null or platform_fee + tutor_net = price),
  check (status <> 'held' or hold_expires_at is not null),
  -- brak podwójnej rezerwacji: statusy blokujące kalendarz (SPEC.md "Statusy blokujące kalendarz")
  constraint lessons_no_overlap exclude using gist (
    tutor_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('held', 'scheduled', 'confirmed'))
);

create index lessons_tutor_starts_idx on public.lessons (tutor_id, starts_at);
create index lessons_student_idx on public.lessons (student_id);
create index lessons_booking_idx on public.lessons (booking_id);
create index lessons_status_idx on public.lessons (status);

create table public.lesson_events (
  id bigint generated always as identity primary key,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  from_status public.lesson_status,
  to_status public.lesson_status not null,
  reason text,
  created_at timestamptz not null default now()
);

create index lesson_events_lesson_idx on public.lesson_events (lesson_id, created_at);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  lesson_id uuid references public.lessons (id) on delete restrict,
  amount integer not null check (amount > 0),
  stripe_refund_id text unique,
  reason text,
  created_at timestamptz not null default now()
);

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null unique references public.lessons (id) on delete restrict,
  tutor_id uuid not null references public.tutors (id) on delete restrict,
  amount integer not null check (amount > 0),
  stripe_transfer_id text unique,
  status public.transfer_status not null default 'pending',
  created_at timestamptz not null default now()
);

alter table public.lessons
  add constraint lessons_transfer_id_fkey foreign key (transfer_id) references public.transfers (id) on delete restrict;

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  stripe_subscription_id text not null unique,
  status text not null,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete restrict,
  opened_by uuid not null references public.profiles (id) on delete restrict,
  reason text not null,
  description text check (char_length(description) <= 4000),
  status public.dispute_status not null default 'open',
  resolution_amount integer check (resolution_amount >= 0),
  admin_id uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

-- najwyżej jeden otwarty spór na lekcję
create unique index disputes_one_open_per_lesson on public.disputes (lesson_id) where status = 'open';

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null unique references public.lessons (id) on delete restrict,
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  text text check (char_length(text) <= 2000),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index reviews_tutor_idx on public.reviews (tutor_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Czat, notatki, weryfikacja, powiadomienia
-- ---------------------------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  -- płacący: rodzic albo uczeń dorosły
  parent_id uuid not null references public.profiles (id) on delete cascade,
  contact_unlocked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (tutor_id, parent_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  attachments jsonb not null default '[]'::jsonb,
  is_masked boolean not null default false,
  created_at timestamptz not null default now()
);

create index messages_conversation_idx on public.messages (conversation_id, created_at);

create table public.lesson_notes (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null unique references public.lessons (id) on delete cascade,
  topic text check (char_length(topic) <= 200),
  went_well text check (char_length(went_well) <= 2000),
  to_improve text check (char_length(to_improve) <= 2000),
  homework text check (char_length(homework) <= 2000),
  progress smallint check (progress between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- osobna tabela, bo RLS działa na wiersze, a nie kolumny
create table public.lesson_private_notes (
  lesson_id uuid primary key references public.lessons (id) on delete cascade,
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  body text not null check (char_length(body) <= 4000),
  updated_at timestamptz not null default now()
);

create table public.verifications (
  tutor_id uuid primary key references public.tutors (id) on delete cascade,
  id_verified boolean not null default false,
  register_check_at timestamptz,
  document_path text,
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  channel public.notification_channel not null default 'email',
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Konfiguracja i idempotencja
-- ---------------------------------------------------------------------------

create table public.settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

create table public.stripe_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------

create trigger set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.students for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.tutors for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.tutor_offerings for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.bookings for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.payments for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.lessons for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.subscriptions for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.lesson_notes for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.lesson_private_notes for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.verifications for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.settings for each row execute function public.set_updated_at();
