-- ---------------------------------------------------------------------------
-- Migrasi 001 — UNIQUE index pada users.wallet_address
--
-- Jalankan MANUAL (tidak otomatis):
--   mysql -u root blockchain_logistics < apps/web/sql/migrations/001_users_wallet_unique.sql
--
-- Tujuan: satu wallet hanya boleh tertaut ke satu akun. NULL tetap boleh
-- berulang (user yang belum menautkan wallet).
-- ---------------------------------------------------------------------------

USE blockchain_logistics;

-- 1) Normalisasi ke lowercase — aplikasi menyimpan wallet dalam lowercase.
UPDATE users
SET wallet_address = LOWER(wallet_address)
WHERE wallet_address IS NOT NULL;

-- 2) Tampilkan duplikat (harus kosong sebelum ALTER).
SELECT LOWER(wallet_address) AS wallet, COUNT(*) AS jumlah
FROM users
WHERE wallet_address IS NOT NULL
GROUP BY LOWER(wallet_address)
HAVING jumlah > 1;

-- 3) Tambah UNIQUE index. Akan gagal bila masih ada duplikat — bersihkan dulu.
ALTER TABLE users
  ADD UNIQUE KEY users_wallet_address_unique (wallet_address);
