-- Performance Hub — data latihan milik pengguna, tersinkron per akun.
-- Satu dokumen AppData (profil, aktivitas, metrik, rencana, chat, kv) per user.
-- Browser mengakses tabel ini memakai sesi Supabase Auth; RLS membatasi ke
-- baris milik user yang sedang login, jadi publishable key tidak bisa membaca
-- data pengguna lain.

create table if not exists public.user_app_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_app_data is
  'Satu dokumen AppData per pengguna Performance Hub. Diakses lewat Supabase Auth + RLS.';

create or replace function public.user_app_data_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_app_data_touch_updated_at on public.user_app_data;
create trigger user_app_data_touch_updated_at
  before update on public.user_app_data
  for each row execute function public.user_app_data_touch_updated_at();

alter table public.user_app_data enable row level security;

-- (select auth.uid()) dipakai agar Postgres menghitungnya sekali per query.
drop policy if exists "user_app_data_select_own" on public.user_app_data;
create policy "user_app_data_select_own"
  on public.user_app_data for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_app_data_insert_own" on public.user_app_data;
create policy "user_app_data_insert_own"
  on public.user_app_data for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_app_data_update_own" on public.user_app_data;
create policy "user_app_data_update_own"
  on public.user_app_data for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_app_data_delete_own" on public.user_app_data;
create policy "user_app_data_delete_own"
  on public.user_app_data for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Tamu tidak punya JWT, jadi tidak boleh menyentuh tabel ini sama sekali.
revoke all on public.user_app_data from anon;
revoke all on public.user_app_data from authenticated;
grant select, insert, update, delete on public.user_app_data to authenticated;
grant all on public.user_app_data to service_role;
