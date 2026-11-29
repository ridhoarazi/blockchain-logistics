# Blockchain Logistics Tracking System (UAS)

Sistem tracking logistik berbasis blockchain yang berjalan **sepenuhnya lokal** di Windows (Laragon + Hardhat + Next.js). Tidak butuh Supabase, Vercel, atau layanan cloud.

Alur: **Buyer → Seller → Warehouse → Courier → Buyer (konfirmasi)** dengan escrow ETH on-chain.

## Teknologi

- **Smart Contract**: Solidity ^0.8.24, Hardhat 2, ethers.js 6 — `contracts/Logistics.sol`
- **Frontend**: Next.js 16 (App Router, Turbopack), TypeScript, Tailwind CSS, shadcn Base UI
- **Database**: MySQL lokal via Laragon (`mysql2` pool, query parameterized, migration SQL di repo)
- **Auth Lokal**: bcrypt + jose (JWT), session cookie `bl-session` (httpOnly, sameSite=lax, 7 hari)
- **File Upload**: Local filesystem `apps/web/storage/order-evidence/` (privat, di luar `public/`) + metadata di MySQL; file disajikan via `GET /api/evidence/file/[id]` yang memeriksa sesi + pihak order
- **Wallet**: MetaMask → Hardhat Local (chainId 31337, RPC `http://127.0.0.1:8545`)

## Struktur Project

```
blockchain-logistics/
├── contracts/           # Solidity contracts (Hardhat)
│   └── Logistics.sol    # Kontrak utama (138 baris, 50 test passing)
├── scripts/             # Deploy & demo scripts
├── test/                # Hardhat tests (50 passing)
├── apps/web/            # Next.js frontend
│   ├── src/
│   │   ├── app/         # App Router pages + API routes
│   │   ├── components/  # UI components
│   │   └── lib/         # Utilities (db, auth, chain, orders, wallet)
│   ├── sql/
│   │   └── schema.sql   # MySQL migration
│   ├── storage/
│   │   └── order-evidence/ # File bukti privat (di luar public/, di-gitignore)
│   ├── public/
│   │   └── uploads/     # (legacy) upload lama
│   ├── .env.example
│   └── package.json
├── hardhat.config.cjs
├── package.json
└── README.md
```

## Quick Start (Workflow Demo UAS)

### 1. Prasyarat
- Windows + Laragon (MySQL 8.0.30, port 3306)
- Node.js 20+ (tested Node 26.5.1)
- MetaMask browser extension
- Git Bash / terminal bash

### 2. Install Dependencies
```bash
# Root (Hardhat)
cd blockchain-logistics
npm install

# Frontend
cd apps/web
npm install
```

### 3. Database MySQL (Laragon)
```bash
# Start MySQL di Laragon (Services → MySQL → Start)
# Jalankan migration:
mysql -u root < apps/web/sql/schema.sql
```
Database `blockchain_logistics` dibuat dengan tabel:
- `users` — email, password_hash (bcrypt), role, wallet_address
- `order_metadata` — data order off-chain (nama barang, alamat, dll)
- `order_evidence` — metadata bukti file + SHA-256

### 4. Environment Variables
```bash
# Frontend
cd apps/web
cp .env.example .env.local
# Isi JWT_SECRET (generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
# NEXT_PUBLIC_CONTRACT_ADDRESS diisi setelah deploy kontrak (langkah 6)
```

### 4b. Membuat Admin (di luar signup publik)

Signup publik hanya memperbolehkan role `buyer`, `seller`, `warehouse`, dan `courier`. Untuk membuat akun admin, gunakan script CLI agar password tidak masuk ke shell history:

```bash
cd apps/web
node scripts/create-admin.mjs admin@demo.local
# Masukkan password saat diminta (input tidak ditampilkan)
```

Script akan:
- Validasi email dan password (min 6 karakter, maks 72 karakter).
- Hash password dengan bcrypt (cost 10).
- Insert ke tabel `users` dengan `role='admin'` dan `wallet_address=NULL`.
- Menolak jika email sudah terdaftar.

Selain via script, admin juga dapat dibuat langsung lewat database (MySQL) dengan password yang sudah di-hash bcrypt.

Contoh `.env.local`:
```env
DATABASE_URL=mysql://root:@127.0.0.1:3306/blockchain_logistics
JWT_SECRET=your-32-byte-hex-secret
NEXT_PUBLIC_CHAIN_ID=31337
NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545
NEXT_PUBLIC_CONTRACT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 5. Hardhat Local Blockchain
**Terminal 1** — Start node:
```bash
cd blockchain-logistics
npm run node
```
Menjadi RPC `http://127.0.0.1:8545`, chainId `31337`. Biarkan jalan.

**Terminal 2** — Deploy kontrak:
```bash
cd blockchain-logistics
npm run deploy:local
```
Output: `Contract deployed to: 0x5FbDB2315678afecb367f032d93F642f64180aa3` (atau alamat baru).
Copy alamat ini ke `apps/web/.env.local` → `NEXT_PUBLIC_CONTRACT_ADDRESS`.

**Terminal 2 (lanjut)** — Demo data (opsional):
```bash
npm run demo:local
npm run demo:stages
```
Membuat 6 order on-chain (#1 Completed, #2–#6 berbagai stage).

### 6. MetaMask Setup
1. Buka MetaMask → Networks → Add Network:
   - Network Name: `Hardhat Local`
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `31337`
   - Currency: `ETH`
2. Import account: gunakan private key dari output `npm run node` (akun Hardhat lokal, mis. account #0 / 10000 ETH). Private key dicetak di terminal Hardhat itu sendiri — jangan commit atau simpan di repo.

### 7. Frontend Development
**Terminal 3**:
```bash
cd apps/web
npm run dev
```
Buka http://localhost:3000

### 8. Menggunakan Aplikasi
1. **Login/Register** di `/login` — pilih role demo (Admin/Buyer/Seller/Warehouse/Courier)
2. **Dashboard** `/dashboard/orders` — daftar order (filter per role)
3. **Buat Order** `/dashboard/orders/new` (Buyer) — isi form, klik **Bayar & Buat Order** → MetaMask popup `buy()` + escrow 0.01 ETH
4. **Detail Order** `/dashboard/orders/[id]` — status on-chain real-time, aksi per role:
   - Seller: **Terima Order** (`accept()`)
   - Warehouse: **Kemas** (`pack()` + upload bukti)
   - Courier: **Kirim** (`ship()` + bukti) → **Antar** (`deliver()` + bukti)
   - Buyer: **Konfirmasi Terima** (`confirm()` → escrow cair ke Seller)
   - Buyer (status Paid): **Batalkan** (`cancel()` → refund)
5. **Tracking Publik** `/track/[id]` — lihat status kontrak + QR code
6. **Admin Role** `/dashboard/admin/roles` — set role wallet on-chain via `setRoles()`

## Alur Penggunaan (End-to-End)

Berikut alur lengkap dari signup hingga order selesai, sesuai prinsip UAS:
hak akses diturunkan dari data on-chain + wallet terverifikasi tanda tangan,
bukan dari metadata off-chain atau input klien.

1. **Signup & Login**
   - Akses `/login` → pilih `Register` → isi email, password, role (`buyer`/`seller`/`warehouse`/`courier`).
   - Role `admin` **tidak** bisa via signup publik; gunakan script CLI `node scripts/create-admin.mjs <email>`.
   - Login → dapat session cookie `bl-session` (HttpOnly, 7 hari).

2. **Tautkan Wallet (Wajib sebelum buat order / upload bukti)**
   - Di header dashboard (atau halaman profil) klik **"Tautkan wallet"**.
   - Frontend memanggil `GET /api/auth/wallet/nonce` → dapat pesan berisi nonce acak.
   - `signer.signMessage(pesan)` → signature.
   - `POST /api/auth/wallet` `{address, signature}` → server verifikasi `ethers.verifyMessage`.
   - Lolos: wallet disimpan ke DB (`users.wallet_address`, lowercase), session JWT bisa basi → refresh `/api/auth/me` menampilkan wallet terbaru.
   - Satu wallet hanya satu akun (UNIQUE index). Coba tautkan sama ke akun lain → `409`.

3. **Admin Set Role On-Chain**
   - Login sebagai admin → `/dashboard/admin/roles`.
   - Masukkan alamat wallet user → pilih role (Seller/Warehouse/Courier/Buyer) → klik **Set Role**.
   - Transaksi `setRoles()` on-chain → event `RoleUpdated`.
   - Role on-chain inilah yang divalidasi kontrak saat transisi status (`require(msg.sender == role)`).
   - Role di database (`users.role`) bersifat metadata; bukan sumber kebenaran.

4. **Buat Order (Buyer)**
   - Login sebagai buyer (wallet sudah tertaut & punya role Buyer on-chain).
   - `/dashboard/orders/new` → isi form barang & alamat.
   - Klik **Bayar & Buat Order** → MetaMask `buy(metadataHash, amount)` → status on-chain `Paid`.
   - Server POST `/api/orders` → validasi on-chain (`getOrder(id)`): order ada, status bukan None, buyer on-chain = wallet user, address/amount body cocok on-chain.
   - Metadata disimpan ke MySQL dengan alamat **dari on-chain** (sumber kebenaran).

5. **Alur Order (Seller → Warehouse → Courier → Buyer)**
   - **Seller** (`accept()`): status `Accepted`.
   - **Warehouse** (`pack()` + upload bukti): status `Packed`. Upload: `POST /api/evidence` stage `pack` — validasi wallet = warehouse on-chain, uploaderAddress = warehouse on-chain.
   - **Courier** (`ship()` + bukti): status `InTransit`. Upload stage `ship` — validasi courier on-chain.
   - **Courier** (`deliver()` + bukti): status `Delivered`. Upload stage `deliver` — validasi courier on-chain.
   - **Buyer** (`confirm()`): status `Completed` → escrow cair ke Seller.

6. **Tracking Publik**
   - `/track/[id]` terbuka tanpa login. Hanya status on-chain + `item_name` dari metadata (tanpa PII, event, timestamp).

7. **PATCH Evidence (tx hash)**
   - Setelah transaksi on-chain (pack/ship/deliver/confirm), pemilik bukti (uploader) atau admin mengirim `PATCH /api/evidence/[id] {on_chain_tx}`.
   - Validasi wajib: receipt ada dan `receipt.status === 1`; `receipt.to == CONTRACT_ADDRESS`; `receipt.from` = wallet uploader bukti (lowercase); ada event `OrderUpdated` dari kontrak dengan `id == order_id` bukti dan `evidenceHash == sha256` bukti (di-parse via `Interface` dari `LogisticsABI`). Tolak 422 dengan pesan jelas jika salah satu gagal.

8. **Akses File Bukti (privat)**
   - File bukti disimpan di `apps/web/storage/order-evidence/<orderId>/` — **di luar `public/`**, tidak bisa diakses lewat URL statis.
   - Unduh/lihat lewat `GET /api/evidence/file/[id]`: wajib sesi; hanya admin atau wallet (dari DB) yang termasuk 4 pihak order (alamat on-chain) yang boleh. Non-pihak → 403; tanpa sesi → 401. Respons memakai `Content-Type` dari `mime_type` dan `Content-Disposition: inline`.

---

## Fitur yang Berfungsi (Verified)

| Fitur | Status |
|-------|--------|
| Smart contract Logistics.sol (138 lines) | ✅ 50 test passing |
| Hardhat local node + deploy | ✅ |
| MetaMask connect + network switch | ✅ |
| MySQL Laragon + migration | ✅ |
| Auth lokal (register/login/logout/session) | ✅ |
| Role demo (localStorage + React context) | ✅ |
| Dashboard per role | ✅ |
| Create order + escrow `buy()` | ✅ |
| Order flow: accept → pack → ship → deliver → confirm | ✅ |
| Cancel order (Paid) + refund | ✅ |
| Upload bukti file (local FS + MySQL metadata) | ✅ |
| SHA-256 hash evidence → digunakan on-chain | ✅ |
| Attach tx hash ke evidence | ✅ |
| Tracking publik + QR code | ✅ |
| TypeScript check (`tsc --noEmit`) | ✅ Exit 0 |
| ESLint | ✅ 0 errors |
| Next.js build | ✅ Compiles successfully |

## Testing & Verifikasi

```bash
# Hardhat tests (50 passing)
cd blockchain-logistics
npm test

# Frontend
cd apps/web
npx tsc --noEmit   # typecheck OK
npm run lint       # 0 errors
npm run build      # Next.js build OK
```

## Smart Contract: Logistics.sol (Tidak Diubah)

File: `contracts/Logistics.sol` (138 baris, 50 test passing)

- **Enum Status**: `None(0) → Paid(1) → Accepted(2) → Packed(3) → InTransit(4) → Delivered(5) → Completed(6) / Cancelled(7)`
- **Role-based access**: Admin `setRoles`, tiap transisi divalidasi `require(msg.sender == role && status == expected)`
- **Escrow native ETH**: Dibayar di `buy()`, dicairkan di `confirm()` ke seller, refund di `cancel()` ke buyer
- **Evidence hash**: `pack/ship/deliver` wajib kirim `bytes32` hash bukti off-chain
- **Reentrancy guard**: `nonReentrant` pada `confirm` & `cancel`
- **View helper**: `rolesOf(address)`, `orderCount()`, `getOrder(uint256)`

**Kontrak ini sengaja tidak diubah** — merupakan bagian inti tugas UAS.

## Database Schema (MySQL)

File: `apps/web/sql/schema.sql`

- `users` — autentikasi lokal (bcrypt) + role + wallet_address opsional
- `order_metadata` — data tambahan order (nama barang, alamat, catatan)
- `order_evidence` — metadata file bukti + SHA-256 + tx hash on-chain

Status transaksi & escrow **hanya** dibaca dari smart contract. MySQL hanya untuk metadata off-chain.

## Environment Variables

| Variabel | Deskripsi | Wajib |
|----------|-----------|-------|
| `DATABASE_URL` | MySQL connection string (`mysql://root:@127.0.0.1:3306/blockchain_logistics`) | Ya |
| `JWT_SECRET` | Secret untuk sign JWT (32 byte hex) | Ya |
| `NEXT_PUBLIC_CHAIN_ID` | Chain ID wallet (`31337`) | Ya |
| `NEXT_PUBLIC_RPC_URL` | RPC Hardhat (`http://127.0.0.1:8545`) | Ya |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Alamat `Logistics.sol` hasil deploy | Ya |
| `NEXT_PUBLIC_APP_URL` | Base URL app (`http://localhost:3000`) | Ya |
| `TRUST_PROXY` | Set `true` hanya jika di balik reverse proxy tepercaya; mengaktifkan pembacaan `x-forwarded-for` untuk rate limiter. **Tanpa `TRUST_PROXY=true`, semua request tanpa proxy memakai bucket `"local"` yang sama** (satu bucket bersama untuk semua klien) | Tidak |

**JANGAN** commit `.env.local` berisi secret asli (sudah di-gitignore).

## Troubleshooting

| Masalah | Solusi |
|---------|--------|
| MySQL connection refused | Pastikan Laragon MySQL running (port 3306), user `root` no password |
| `DATABASE_URL` salah | Cek `.env.local`, format: `mysql://root:@127.0.0.1:3306/blockchain_logistics` |
| Contract address tidak cocok | Deploy ulang `npm run deploy:local`, copy address baru ke `.env.local`, restart `npm run dev` |
| MetaMask "wrong network" | Tambah network Hardhat Local (chainId 31337), switch ke network itu |
| "Insufficient funds" | Import akun Hardhat dari private key yang dicetak `npm run node` (jangan simpan di repo) |
| File upload gagal | Cek folder `apps/web/storage/order-evidence/` writable, ukuran ≤ 10 MB, tipe JPG/PNG/WEBP/PDF |
| Build/TypeScript error | Jalankan `npx tsc --noEmit` dan `npm run lint` untuk detail |

## Migrasi File Bukti Lama (Selesai)

| Baris `order_evidence` | Tindakan | Keterangan |
|---|---|---|
| id 3–9 (order 1) | Dipindah `public/uploads/order-evidence/1/` → `storage/order-evidence/1/`, `file_path` di-URL-kan | GET route kini layani file |
| id 1–2 (order 7) | File sumber sudah hilang sebelum reset | `file_path` ditinggal legacy; GET merespon 404 ("File bukti tidak ditemukan") secara sengaja |

## Reset Chain Ulang (Reproduktif)

Setelah `npm run node` (Hardhat fresh):

1. `npm run deploy:local` → salin alamat baru ke `.env.local` (`NEXT_PUBLIC_CONTRACT_ADDRESS`)
2. Restart `npm run dev`
3. `npm run demo:local` → seed order 1–2 on-chain
4. Sinkronkan `order_metadata` agar alamat 4 pihak order sesuai on-chain (buyer, seller, warehouse, courier), lalu upload bukti baru lewat UI/API.

Contract address dan alamat pihak order selalu dicek terhadap RPC lokal, tidak disimpan statis di kode.

## Catatan Keamanan (Demo Only)

- Private key **tidak pernah** dikirim ke frontend, database, GitHub, atau log.
- Password di-hash bcrypt (cost 10), session JWT di cookie httpOnly.
- Data sensitif disimpan **off-chain** di MySQL lokal.
- Database **bukan** sumber kebenaran status transaksi → kebenaran = kontrak/event on-chain.
- Hanya Hardhat local; **tidak ada uang sungguhan** dan tidak ada deploy testnet/mainnet.

## Lisensi

MIT — untuk keperluan edukasi UAS.