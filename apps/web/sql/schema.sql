-- ---------------------------------------------------------------------------
-- Blockchain Logistics — schema MySQL lokal (Laragon)
-- Jalankan sekali: mysql -u root < apps/web/sql/schema.sql
-- atau copy-paste ke phpMyAdmin / HeidiSQL.
--
-- Catatan: tabel ini HANYA menyimpan data off-chain (metadata order, alamat
-- pengiriman, bukti file, user). Status order, escrow, dan aktor on-chain tetap
-- dibaca dari smart contract Logistics.sol.
-- ---------------------------------------------------------------------------

CREATE DATABASE IF NOT EXISTS blockchain_logistics
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE blockchain_logistics;

CREATE TABLE IF NOT EXISTS users (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email             VARCHAR(255)    NOT NULL UNIQUE,
  password_hash     VARCHAR(255)    NOT NULL,
  role              ENUM('admin', 'buyer', 'seller', 'warehouse', 'courier') NOT NULL DEFAULT 'buyer',
  wallet_address    CHAR(42)        NULL,
  created_at        TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,
  -- Satu wallet hanya boleh tertaut ke satu akun. NULL boleh berulang (belum tertaut).
  UNIQUE KEY users_wallet_address_unique (wallet_address)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS order_metadata (
  order_id          BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  buyer_address     CHAR(42)        NOT NULL,
  seller_address    CHAR(42)        NOT NULL,
  warehouse_address CHAR(42)        NOT NULL,
  courier_address   CHAR(42)        NOT NULL,
  item_name         VARCHAR(120)    NOT NULL,
  item_description  VARCHAR(1000)   NULL,
  item_category     VARCHAR(60)     NULL,
  amount_wei        DECIMAL(65, 0)  NOT NULL,
  recipient_name    VARCHAR(120)    NOT NULL,
  recipient_phone   VARCHAR(40)     NULL,
  address_line      VARCHAR(255)    NOT NULL,
  city              VARCHAR(80)     NULL,
  province          VARCHAR(80)     NULL,
  postal_code       VARCHAR(20)     NULL,
  notes             VARCHAR(500)    NULL,
  created_at        TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS order_evidence (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id         BIGINT UNSIGNED NOT NULL,
  stage            ENUM('pack', 'ship', 'deliver', 'receive') NOT NULL,
  uploader_address CHAR(42)        NOT NULL,
  file_name        VARCHAR(255)    NOT NULL,
  file_path        VARCHAR(255)    NOT NULL,
  mime_type        VARCHAR(100)    NULL,
  size_bytes       INT UNSIGNED    NULL,
  sha256           CHAR(66)        NOT NULL,
  on_chain_tx      VARCHAR(66)     NULL,
  created_at       TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY order_evidence_order_idx (order_id, created_at)
) ENGINE = InnoDB;