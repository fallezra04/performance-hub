-- Performance Hub — penyimpanan sisi server (token Strava, dsb).
-- Jalankan sekali di Supabase Dashboard → SQL Editor → New query → Run.
-- Atau: npx supabase link --project-ref <ref> && npx supabase db push

create table if not exists public.app_store (
  key text primary key check (char_length(key) between 1 and 128),
  record jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.app_store is
  'JSONB records for the Performance Hub server (Strava OAuth tokens). Only the secret key may access it.';

create or replace function public.app_store_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists app_store_touch_updated_at on public.app_store;
create trigger app_store_touch_updated_at
  before update on public.app_store
  for each row execute function public.app_store_touch_updated_at();

-- RLS aktif tanpa policy: publishable/anon key tidak bisa membaca atau menulis.
-- Secret key (service role) melewati RLS, jadi hanya route handler server yang punya akses.
alter table public.app_store enable row level security;
