-- Powiadomienia push w aplikacji mobilnej: token Expo urządzenia przypisany do konta.
-- Zapis i odczyt wyłącznie przez serwer (API /api/v1/push-tokens, wysyłka w lib/push.ts).

create table public.push_tokens (
  token text primary key check (char_length(token) between 10 and 300),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
-- brak grantów i polityk dla anon / authenticated: tylko service role
