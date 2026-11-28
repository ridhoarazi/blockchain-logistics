-- Phase 3B: tabel order (metadata, pengiriman, bukti) + RLS + Storage bucket.
-- Jalankan di Supabase Dashboard -> SQL Editor (project: qmocaqqcztpbsayqeknm).
-- Idempotent: aman dijalankan ulang.
-- Prasyarat: migration `20261125120000_create_profiles.sql` sudah dijalankan.

begin;

-- ---------------------------------------------------------------------------
-- 1. Indeks wallet pada profiles (pemetaan wallet <-> akun, untuk RLS)
-- ---------------------------------------------------------------------------
create index if not exists profiles_wallet_address_idx
  on public.profiles (lower(wallet_address))
  where wallet_address is not null;

-- ---------------------------------------------------------------------------
-- 2. Tabel metadata order
-- ---------------------------------------------------------------------------
create table if not exists public.order_metadata (
  order_id bigint primary key check (order_id > 0),
  buyer_id uuid not null references auth.users (id) on delete cascade,
  buyer_address text not null check (buyer_address ~ '^0x[0-9a-fA-F]{40}$'),
  seller_address text not null check (seller_address ~ '^0x[0-9a-fA-F]{40}$'),
  warehouse_address text not null check (warehouse_address ~ '^0x[0-9a-fA-F]{40}$'),
  courier_address text not null check (courier_address ~ '^0x[0-9a-fA-F]{40}$'),
  item_name text not null check (char_length(item_name) between 1 and 120),
  item_description text check (char_length(item_description) <= 1000),
  item_category text,
  amount_wei numeric(78,0) not null check (amount_wei > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.order_metadata is
  'Metadata off-chain untuk order (nama item, alamat pengiriman, dll.). order_id sinkron dengan id on-chain Logistics.sol. Status order BUKAN disimpan di sini — baca dari smart contract.';
comment on column public.order_metadata.amount_wei is
  'Nilai escrow dalam wei (string numerik), referensi asli ada on-chain.';

-- ---------------------------------------------------------------------------
-- 3. Tabel pengiriman (PII terpisah, akses terbatas peserta order)
-- ---------------------------------------------------------------------------
create table if not exists public.order_shipping (
  order_id bigint primary key references public.order_metadata (order_id) on delete cascade,
  recipient_name text not null check (char_length(recipient_name) between 1 and 120),
  recipient_phone text,
  address_line text not null check (char_length(address_line) between 1 and 255),
  city text,
  province text,
  postal_code text,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. Tabel bukti transaksi
-- ---------------------------------------------------------------------------
create table if not exists public.order_evidence (
  id uuid primary key default gen_random_uuid(),
  order_id bigint not null references public.order_metadata (order_id) on delete cascade,
  stage text not null check (stage in ('pack','ship','deliver','receive')),
  uploader_id uuid not null references auth.users (id) on delete cascade,
  uploader_address text not null check (uploader_address ~ '^0x[0-9a-fA-F]{40}$'),
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text check (char_length(mime_type) <= 100),
  size_bytes bigint check (size_bytes > 0),
  sha256 text not null check (sha256 ~ '^0x[0-9a-f]{64}$'),
  on_chain_tx text,
  created_at timestamptz not null default now()
);

comment on table public.order_evidence is
  'Metadata file bukti (packing/pengiriman/penerimaan). File asli di Supabase Storage bucket `order-evidence`. Hash SHA-256 dicatat on-chain via evidenceHash.';
comment on column public.order_evidence.sha256 is
  'SHA-256 file asli (0x + 64 hex). Hash hanya membuktikan integritas data, bukan kebenaran isi foto.';
comment on column public.order_evidence.on_chain_tx is
  'Hash transaksi on-chain (pack/ship/deliver) setelah receipt dikonfirmasi.';

-- ---------------------------------------------------------------------------
-- 5. Fungsi helper RLS: apakah auth.uid() adalah peserta order
--    (security definer agar RLS tabel/profiles tidak membangun jejak rekursif;
--    fungsi ini hanya mengembalikan boolean, tidak reveals data)
-- ---------------------------------------------------------------------------
create or replace function public.is_order_participant(p_order bigint, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.order_metadata m
    join public.profiles pr on pr.id = p_uid
    where m.order_id = p_order
      and pr.wallet_address is not null
      and (
        m.buyer_id = p_uid
        or lower(m.seller_address) = lower(pr.wallet_address)
        or lower(m.warehouse_address) = lower(pr.wallet_address)
        or lower(m.courier_address) = lower(pr.wallet_address)
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- 6. Fungsi helper: ambil order_id dari path file storage
-- ---------------------------------------------------------------------------
create or replace function public.order_id_from_path(p_path text)
returns bigint
language sql
immutable
strict
as $$
  select split_part(p_path, '/', 1)::bigint
  where split_part(p_path, '/', 1) ~ '^[0-9]+$';
$$;

-- ---------------------------------------------------------------------------
-- 7. RLS untuk order_metadata
-- ---------------------------------------------------------------------------
alter table public.order_metadata enable row level security;

drop policy if exists "order_metadata_select_participant" on public.order_metadata;
create policy "order_metadata_select_participant"
  on public.order_metadata
  for select
  to authenticated
  using (public.is_order_participant(order_id, auth.uid()));

drop policy if exists "order_metadata_insert_buyer" on public.order_metadata;
create policy "order_metadata_insert_buyer"
  on public.order_metadata
  for insert
  to authenticated
  with check (
    buyer_id = auth.uid()
    and exists (
      select 1 from public.profiles pr
      where pr.id = auth.uid()
        and pr.wallet_address is not null
        and lower(pr.wallet_address) = lower(buyer_address)
    )
  );

drop policy if exists "order_metadata_update_buyer" on public.order_metadata;
create policy "order_metadata_update_buyer"
  on public.order_metadata
  for update
  to authenticated
  using (buyer_id = auth.uid())
  with check (buyer_id = auth.uid());

revoke insert, update, delete on public.order_metadata from anon, authenticated;
grant select on public.order_metadata to authenticated;
grant insert (order_id, buyer_id, buyer_address, seller_address, warehouse_address, courier_address, item_name, item_description, item_category, amount_wei) on public.order_metadata to authenticated;
grant update (item_name, item_description, item_category, updated_at) on public.order_metadata to authenticated;

-- ---------------------------------------------------------------------------
-- 8. RLS untuk order_shipping
-- ---------------------------------------------------------------------------
alter table public.order_shipping enable row level security;

drop policy if exists "order_shipping_select_participant" on public.order_shipping;
create policy "order_shipping_select_participant"
  on public.order_shipping
  for select
  to authenticated
  using (exists (
    select 1 from public.order_metadata m
    join public.profiles pr on pr.id = auth.uid()
    where m.order_id = order_shipping.order_id
      and pr.wallet_address is not null
      and (m.buyer_id = auth.uid()
        or lower(m.seller_address) = lower(pr.wallet_address)
        or lower(m.warehouse_address) = lower(pr.wallet_address)
        or lower(m.courier_address) = lower(pr.wallet_address))
  ));

drop policy if exists "order_shipping_insert_buyer" on public.order_shipping;
create policy "order_shipping_insert_buyer"
  on public.order_shipping
  for insert
  to authenticated
  with check (exists (
    select 1 from public.order_metadata m
    where m.order_id = order_shipping.order_id
      and m.buyer_id = auth.uid()
  ));

drop policy if exists "order_shipping_update_buyer" on public.order_shipping;
create policy "order_shipping_update_buyer"
  on public.order_shipping
  for update
  to authenticated
  using (exists (
    select 1 from public.order_metadata m
    where m.order_id = order_shipping.order_id
      and m.buyer_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.order_metadata m
    where m.order_id = order_shipping.order_id
      and m.buyer_id = auth.uid()
  ));

revoke insert, update, delete on public.order_shipping from anon, authenticated;
grant select on public.order_shipping to authenticated;
grant insert on public.order_shipping to authenticated;
grant update (recipient_name, recipient_phone, address_line, city, province, postal_code, notes, updated_at) on public.order_shipping to authenticated;

-- ---------------------------------------------------------------------------
-- 9. RLS untuk order_evidence
-- ---------------------------------------------------------------------------
alter table public.order_evidence enable row level security;

drop policy if exists "order_evidence_select_participant" on public.order_evidence;
create policy "order_evidence_select_participant"
  on public.order_evidence
  for select
  to authenticated
  using (public.is_order_participant(order_id, auth.uid()));

drop policy if exists "order_evidence_insert_stage_owner" on public.order_evidence;
create policy "order_evidence_insert_stage_owner"
  on public.order_evidence
  for insert
  to authenticated
  with check (
    uploader_id = auth.uid()
    and public.is_order_participant(order_id, auth.uid())
    and exists (
      select 1
      from public.order_metadata m
      join public.profiles pr on pr.id = auth.uid()
      where m.order_id = order_evidence.order_id
        and pr.wallet_address is not null
        and (
          (stage = 'pack'      and lower(m.warehouse_address) = lower(pr.wallet_address)) or
          (stage = 'ship'      and lower(m.courier_address) = lower(pr.wallet_address)) or
          (stage = 'deliver'   and lower(m.courier_address) = lower(pr.wallet_address)) or
          (stage = 'receive'   and m.buyer_id = auth.uid())
        )
    )
  );

drop policy if exists "order_evidence_update_on_chain_tx" on public.order_evidence;
create policy "order_evidence_update_on_chain_tx"
  on public.order_evidence
  for update
  to authenticated
  using (uploader_id = auth.uid())
  with check (uploader_id = auth.uid());

revoke insert, update, delete on public.order_evidence from anon, authenticated;
grant select on public.order_evidence to authenticated;
grant insert on public.order_evidence to authenticated;
grant update (on_chain_tx) on public.order_evidence to authenticated;

-- ---------------------------------------------------------------------------
-- 10. updated_at otomatis
-- ---------------------------------------------------------------------------
drop trigger if exists order_metadata_set_updated_at on public.order_metadata;
create trigger order_metadata_set_updated_at
  before update on public.order_metadata
  for each row
  execute function public.set_updated_at();

drop trigger if exists order_shipping_set_updated_at on public.order_shipping;
create trigger order_shipping_set_updated_at
  before update on public.order_shipping
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 11. Storage: bucket order-evidence (private)
--    (insert/delete bucket membutuhkan role postgres — aman dijalankan lewat SQL Editor)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'order-evidence',
  'order-evidence',
  false,
  10485760,   -- 10 MB
  array['image/jpeg','image/png','image/webp','application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "evidence_select_participant" on storage.objects;
create policy "evidence_select_participant"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'order-evidence'
    and name ~ '^[0-9]+/'
    and public.is_order_participant(public.order_id_from_path(name), auth.uid())
  );

drop policy if exists "evidence_insert_stage_owner" on storage.objects;
create policy "evidence_insert_stage_owner"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'order-evidence'
    and name ~ '^[0-9]+/'
    and public.is_order_participant(public.order_id_from_path(name), auth.uid())
  );

drop policy if exists "evidence_delete_uploader" on storage.objects;
create policy "evidence_delete_uploader"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'order-evidence'
    and name ~ '^[0-9]+/'
    and exists (
      select 1
      from public.order_evidence e
      join public.order_metadata m on m.order_id = e.order_id
      where e.storage_path = name
        and e.uploader_id = auth.uid()
        and m.buyer_id = auth.uid()   -- buyer dapat menghapus bukti penerimaan miliknya
    )
  );

-- Catatan: grant pada storage.objects sudah diberikan Supabase secara default untuk role
-- `authenticated`. Sengaja tidak ada `revoke`/`grant` global di sini karena itu akan
-- memengaruhi bucket lain di project yang sama. Akses dibatasi oleh policy di atas.

commit;
