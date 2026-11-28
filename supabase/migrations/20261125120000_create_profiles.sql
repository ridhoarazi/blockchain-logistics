-- Phase 3A: tabel `profiles`, RLS, trigger profil otomatis.
-- Jalankan di Supabase Dashboard -> SQL Editor (project: qmocaqqcztpbsayqeknm).
-- Idempotent: aman dijalankan ulang.

begin;

-- ---------------------------------------------------------------------------
-- 1. Tabel profil
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  wallet_address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length
    check (display_name is null or char_length(display_name) between 1 and 80),
  constraint profiles_wallet_address_format
    check (wallet_address is null or wallet_address ~ '^0x[0-9a-fA-F]{40}$')
);

comment on table public.profiles is
  'Profil off-chain pengguna. id = auth.users.id. Role aplikasi/blockchain TIDAK disimpan di sini.';
comment on column public.profiles.wallet_address is
  'Alamat wallet publik (0x...). Private key tidak pernah disimpan.';

-- ---------------------------------------------------------------------------
-- 2. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

-- Baca: hanya baris milik sendiri.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

-- Ubah: hanya baris milik sendiri. `with check` mencegah memindahkan id ke user lain.
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Sengaja TIDAK ada policy INSERT/DELETE untuk authenticated:
--   * baris dibuat oleh trigger `handle_new_user()` (security definer),
--   * baris dihapus otomatis lewat ON DELETE CASCADE saat auth.users dihapus.

-- ---------------------------------------------------------------------------
-- 3. Hak akses kolom (pertahanan tambahan di level privilege)
-- ---------------------------------------------------------------------------
-- Cabut semua DML, lalu beri hanya SELECT + UPDATE dua kolom yang boleh diubah user.
-- Ini mencegah user menulis id/created_at/updated_at, dan mencegah kolom role
-- apa pun yang ditambahkan di masa depan ikut bisa diubah dari form profil.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, wallet_address) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- 4. updated_at otomatis
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Profil otomatis setelah sign up
-- ---------------------------------------------------------------------------
-- security definer: trigger berjalan sebagai owner tabel sehingga bisa INSERT
-- walaupun tidak ada policy INSERT untuk authenticated. search_path dikosongkan
-- dan semua nama tabel ditulis skema-lengkap (praktik aman untuk security definer).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Pengguna'
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

commit;
