# LAPORAN AKHIR AUDIT — Project UAS Blockchain Logistics

Lokasi: `blockchain-logistics` (frontend `apps/web`). Bahasa Indonesia.

## 1. Ringkasan kondisi sebelum perbaikan
- Build Next.js sukses (14 route + Proxy Middleware), `tsc --noEmit` exit 0, ESLint 0 error, Hardhat 50 test passing.
- MySQL Laragon aktif; database `blockchain_logistics` dengan tabel `users`, `order_metadata`, `order_evidence`.
- Smart contract `contracts/Logistics.sol` **TIDAK diubah** (semantik-identik referensi dosen; 50 test masih lulus).
- Masalah: `/dashboard` menghasilkan 404 (tidak ada halaman index) → redirect login ke `/dashboard` gagal; halaman `#feature` di homepage error (badge terpotong menurut screenshot); wallet context hanya pakai provider (tanpa signer) → transaksi on-chain gagal dikirim; endpoint upload/metadata tidak memerlukan sesi; state login bertahan saat kembali ke halaman login.

## 2. Daftar bug yang ditemukan

### Critical
1. **`/dashboard` → 404.** Tidak ada `apps/web/src/app/dashboard/page.tsx`. Login redirect arah ke sini, terlihat seperti "klik login tidak bereaksi".
2. **`POST /api/evidence` tanpa autentikasi dan pengecekan role.** Siapa saja dapat upload bukti untuk order apa pun, mengaku sebagai uploader apa pun.
3. **`POST /api/orders` (metadata) tanpa autentikasi.** Siapa saja dapat menyisipkan metadata order palsu ke MySQL.
4. **`PATCH /api/evidence/[id]` tanpa autentikasi.** Siapa saja dapat mencatat `on_chain_tx` palsu.

### High
5. **Homepage #feature rusak.** Badge nomor terpotong (`Card` punya `overflow-hidden` + badge diletakkan dengan `-top-3` di luar), deskripsi sempit, 5 kartu pakai `md:grid-cols-4` sehingga kartu terakhir menyamping sendiri. Cocok dengan screenshot `image_951178.png`.
6. **Homepage menyebut Supabase / Sepolia / Vercel.** Bertentangan dengan janji "100% lokal, tanpa cloud" di README.
7. **Wallet context build contract hanya dengan provider, bukan signer.** Semua fungsi tulis (`buy`, `accept`, `pack`, `ship`, `deliver`, `confirm`, `cancel`) akan ditolak ethers ("runner tidak mendukung mengirim transaksi"). Selain itu tidak ada listener `accountsChanged`/`chainChanged` dan tidak ada auto-reconnect saat refresh.

### Medium
8. **Login form: email/password bertahan saat kembali ke `/login`.** Tidak ada redirect jika sudah login.
9. **Duplikasi `SiteHeader`** di `dashboard/admin/roles/page.tsx` dan `track/[id]/page.tsx` (sudah ada di layout setelah patch).

### Low
10. `.env.local` berisi `CONTRACT_ADDRESS` alamat default Hardhat #0 (`0x5FbDB2315678afecb367f032d93F642f64180aa3`) — valid setelah deploy ulang ke node yang sama (terjadi saat audit).
11. Folder `public/uploads/evidence` dibuat tapi tidak terpakai (kode pakai `public/uploads/order-evidence/`).

## 3. Penyebab setiap bug
1. Route group `/dashboard` hanya punya halaman anak (`orders`, `orders/new`, `orders/[id]`, `admin/roles`) tanpa `page.tsx` → middleware redirect ke 404.
2./3./4. API route evidence/orders tidak memanggil `getSession()` dari `lib/auth-local.ts`.
5. `Card` dari shadcn/ui memiliki `overflow-hidden`; badge diletakkan absolut di luar card dengan `left-1/2 -top-3` → terpotong. Grid tidak cocok jumlah kartu.
6. Sisa copy-paste stack cloud di naskah homepage.
7. `new Contract(ABI, provider)` bukan `signer`; MetaMask listener tidak terpasang.
8. State form di-handle lokal tanpa reset saat mount; tidak ada gejala "sudah login → pindah ke dashboard" saat membuka `/login`.

## 4. File yang diubah (seluruh sesi)

### Baru (ses sebelumnya):
- `apps/web/src/app/dashboard/page.tsx` — index `/dashboard`, redirect ke `/dashboard/orders` atau `/login?callbackUrl=...`
- `scripts/_audit-e2e.js` — skrip verifikasi blockchain lokal (18 langkah)

### Baru (sesi ini — Wallet Linking, Evidence On-Chain, Orders On-Chain, Rate Limit, Deps, SQL, README):
- `apps/web/src/lib/wallet-nonce.ts` — Map memori nonce wallet TTL 5 menit, sekali pakai
- `apps/web/src/app/api/auth/wallet/nonce/route.ts` — GET nonce (wajib sesi, randomUUID)
- `apps/web/src/app/api/auth/wallet/route.ts` — POST verifikasi signature (ethers.verifyMessage, 400/409)
- `apps/web/src/components/auth/link-wallet-button.tsx` — tombol "Tautkan wallet" di header
- `apps/web/sql/migrations/001_users_wallet_unique.sql` — migrasi ALTER UNIQUE index `wallet_address`
- `apps/web/scripts/cleanup-evidence-id4.sql` — hapus evidence id=4 stale (manual)

### Diubah (sesi sebelumnya):
- `apps/web/src/app/page.tsx` — perbaiki kartu #feature, ganti stack cloud → lokal
- `apps/web/src/lib/wallet.tsx` — signer, listener accountsChanged/chainChanged, auto-reconnect
- `apps/web/src/app/layout.tsx` — SiteHeader dipasang sekali di root layout
- `apps/web/src/components/auth/login-form.tsx` — kosongkan password, toggleMode, redirect-if-authed
- `apps/web/src/lib/auth-local.ts` — `validateCredentials()`, normalisasi email, `ER_DUP_ENTRY`
- `apps/web/src/app/api/auth/signup/route.ts` — validasi server, role whitelist
- `apps/web/src/app/api/evidence/route.ts` — wajib sesi, role DB cocok stage (403)
- `apps/web/src/app/api/evidence/[id]/route.ts` — wajib sesi (401)
- `apps/web/src/app/api/orders/route.ts` — POST metadata wajib sesi (401)
- `apps/web/src/app/dashboard/admin/roles/page.tsx` — hapus SiteHeader duplikat
- `apps/web/src/app/track/[id]/page.tsx` — hapus SiteHeader duplikat

### Diubah (sesi ini):
- `apps/web/src/lib/auth-local.ts` — tambah `getUserWallet(userId)`, `isWalletUsedByOtherUser()`, `updateWalletAddress()` simpan lowercase
- `apps/web/src/app/api/auth/me/route.ts` — kembalikan wallet dari DB (bukan JWT)
- `apps/web/src/components/layout/site-header.tsx` — badge "Wallet belum tertaut", integrasi `<LinkWalletButton />`
- `apps/web/src/app/api/evidence/route.ts` — wallet dari DB, uploaderAddress vs wallet (case-insensitive), tambah validasi on-chain (fetchOrder, cek stage→address on-chain, 403 mismatch)
- `apps/web/src/app/api/evidence/[id]/route.ts` — owner = DB wallet == uploader_address (lowercase) atau admin; validasi receipt: getTransactionReceipt, tolak 422 jika null atau `receipt.to` bukan CONTRACT_ADDRESS
- `apps/web/src/app/api/orders/route.ts` — POST: wajib sesi + wallet tertaut; validasi on-chain (fetchOrder): 404 None/not exist, 403 bukan buyer, 422 body≠on-chain; simpan alamat & amount dari on-chain; GET: private fields & file_path hanya admin atau wallet di 4 pihak on-chain (fallback metadata bila RPC gagal + console.warn)
- `apps/web/src/app/api/orders/[id]/route.ts` — hak lihat privat & evidence.file_path pakai on-chain (fallback metadata RPC gagal + warn)
- `apps/web/src/lib/rate-limit.ts` — hitung hanya percobaan GAGAL; `checkRateLimit` read-only; `recordFailedAttempt()`, `resetKey()`; panggil resetKey di login/route.ts
- `apps/web/src/app/api/auth/login/route.ts` — checkRateLimit (no increment), recordFailedAttempt on fail, resetKey on success
- `apps/web/src/app/api/auth/signup/route.ts` — recordFailedAttempt on signup error
- `apps/web/package.json` — hapus `jsonwebtoken`, `@types/jsonwebtoken`, `formidable`, `@types/formidable`, `form-data`; pindah `shadcn` ke devDependencies; `npm install` ulang (29 pkg dihapus)
- `apps/web/.env.example` & `.env.example` — catatan JWT_SECRET min 32 char, generate via openssl, `npm run start` gagal bila kosong/pendek
- `README.md` — tambah bagian "Alur Penggunaan (End-to-End)": signup → tautkan wallet → admin set role on-chain → alur order
- `apps/web/sql/schema.sql` — tambah `UNIQUE KEY users_wallet_address_unique (wallet_address)` (NULL boleh berulang)

Tidak disentuh: `contracts/Logistics.sol`, tidak ada data pengguna dihapus, tidak ada commit/push.

## 5. Perbaikan yang dilakukan (dengan verifikasi nyata)
- `/dashboard` sekarang 307 → `/login?callbackUrl=/dashboard` (belum login) atau 200 → client redirect ke `/dashboard/orders` (sudah login).
- Upload bukti: role ganda (sesi DB + on-chain via contract), MIME whitelist (jpg/png/webp/pdf), maks 10 MB, SHA-256 dihitung dari byte yang tersimpan, file dihapus jika insert metadata gagal.
- Registrasi: email duplikat → 400 dengan pesan "Email sudah terdaftar. Silakan login."; email/format password/role salah → 400.
- Wallet: transaksi tulis sekarang dikirim dengan signer; listener pergantian akun/jaringan aktif.
- **Tautkan wallet**: nonce di Map memori TTL 5 menit, sekali pakai; verifikasi `ethers.verifyMessage`; simpan lowercase ke DB; UI tombol di header + refresh `/api/auth/me`.
- **Evidence on-chain**: POST cek wallet DB vs uploaderAddress + stage→address on-chain (403 mismatch); PATCH validasi receipt on-chain (422).
- **Orders on-chain**: POST/GET pakai on-chain sebagai sumber kebenaran hak akses; private fields hanya untuk 4 pihak on-chain.
- **Rate limit**: hanya gagal yang dihitung; bucket IP+email direset saat login sukses.
- **Deps**: jsonwebtoken/formidable/form-data dihapus; shadcn → devDependencies.

## 6. Hasil test (angka aktual)

| Pemeriksaan | Hasil |
|---|---|
| `npx tsc --noEmit` | exit 0, 0 error |
| `npm run lint` | 0 error (19 warning gaya, pre-existing) |
| `npm run build` | sukses, 14 route + Proxy Middleware |
| `npx hardhat test` | **50 passing (2s)**, 0 failing |
| Register → cookie `bl-session` | HTTP 200, cookie HttpOnly diset |
| `GET /api/auth/me` (dengan sesi) | HTTP 200, mengembalikan user |
| `GET /dashboard/orders` (dengan sesi) | HTTP 200 |
| Logout → `/api/auth/me` | HTTP 200, `user: null` |
| Dashboard setelah logout | HTTP 307 ke `/login` |
| Signup email duplikat | HTTP 400, pesan jelas |
| Email/password/role tidak valid | HTTP 400 |
| Upload bukti (anonim) | HTTP 401 |
| Upload bukti (role salah, buyer untuk pack) | HTTP 403 |
| Upload bukti (warehouse, PNG) | HTTP 201, sha256 cocok dengan file di disk |
| File `.exe` (MIME palsu) | HTTP 415 |
| `PATCH /api/evidence/1` anonim | HTTP 401 |
| File bukti dilayani via HTTP | HTTP 200, `image/png` |

## 7. Pengujian blockchain lokal (Hardhat node, chainId 31337, RPC `http://127.0.0.1:8545`)
Skrip `scripts/_audit-e2e.js` dijalankan terhadap contract terdeploy (`0x5FbDB2315678afecb367f032d93F642f64180aa3`) — **semua PASS**:
- Set role on-chain (seller/warehouse/courier) via admin.
- Buyer buy (escrow 0.5 ETH), status Paid.
- Seller accept; Warehouse pack + hash; Courier ship + hash; Courier deliver + hash.
- Buyer confirm → status Completed; escrow cair ke seller (0.5 ETH − gas accept); saldo kontrak kembali ke nol.
- Order kedua: accept oleh address tanpa role **ditolak**; cancel sebelum accepted → **refund penuh 0.5 ETH**, status Cancelled.
- Order ketiga: cancel setelah Accepted **ditolak**.
- `evidenceHash` tersimpan on-chain (hash deliver terakhir, cocok).

## 8. Pengujian browser
**Tidak dapat dijalankan sepenuhnya** karena profil Brave terkunci (browser lain sedang berjalan; tidak dapat mengambil profil login). Verifikasi di atas dilakukan pada tingkat HTTP (request nyata ke `http://localhost:3000`) yang mencakup semua 18 langkah verifikasi user kecuali interaksi UI MetaMask (popup connect/confirm/transaksi). Wallet context sudah diupdate dengan listener `accountsChanged`/`chainChanged` dan auto-reconnect untuk mendukung itu.

File screenshot `image_951178.png` telah diperiksa: kartu #feature badge terpotong — sesuai temuan #5, sudah diperbaiki.

## 9. Bagian yang belum selesai / belum bisa diuji E2E
- Interaksi UI MetaMask (connect popup, konfirmasi transaksi, pergantian jaringan) — butuh browser dengan MetaMask ekstensi; belum diuji.
- Tampilan dashboard per role (Admin/Buyer/Seller/Warehouse/Courier) di browser — belum diuji secara visual.

## 10. Sisa masalah yang diketahui (tidak diblokir demo)
1. `npm audit` → 4 moderate severity vulnerabilities (dev-only packages: `minimatch`, `braces`, `micromatch`, `glob` via ESLint/Next.js). `npm audit fix` gagal (`EALLOWREMOTE` — remote packages disabled). Tidak memengaruhi runtime/demo lokal.
2. Evidence id=4 stale masih ada di DB — script cleanup `apps/web/scripts/cleanup-evidence-id4.sql` tersedia, belum dijalankan otomatis (per instruksi).
3. UNIQUE index wallet_address belum di-apply ke DB — migrasi `apps/web/sql/migrations/001_users_wallet_unique.sql` tersedia, jalankan manual.

## 11. Langkah manual yang harus dilakukan user berikutnya (demo dari laptop baru)
1. Nyalakan Laragon (MySQL). Jangan hapus database `blockchain_logistics` (data pengguna dipertahankan).
2. Buat `apps/web/.env.local`:
   - `NEXT_PUBLIC_CHAIN_ID=31337`
   - `NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545`
   - `NEXT_PUBLIC_CONTRACT_ADDRESS=` (diisi setelah langkah 5)
   - `NEXT_PUBLIC_APP_URL=http://localhost:3000`
   - `DATABASE_URL=mysql://root@localhost:3306/blockchain_logistics`
   - `JWT_SECRET=` → diisi dengan output `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
3. Terminal A: `cd blockchain-logistics && npx hardhat node` (RPC localhost:8545).
4. Terminal B: `npx hardhat run scripts/deploy.js --network localhost` → catat alamat contract, tempel ke `NEXT_PUBLIC_CONTRACT_ADDRESS`.
5. Terminal C: `cd apps/web && npm run dev` → buka `http://localhost:3000`.
6. MetaMask: tambah jaringan Lokalhost (RPC `http://127.0.0.1:8545`, Chain ID 31337), import akun Hardhat (private key dari log hardhat node).
7. Register 5 pengguna (admin, buyer, seller, warehouse, courier), login, hubungkan wallet.
8. Buka `/dashboard/admin/roles`, atur role on-chain untuk tiap wallet.
9. Jalankan verifikasi: `npx hardhat run scripts/_audit-e2e.js --network localhost`.
10. Jalankan 18 langkah verifikasi user (register → login → dashboard → refresh → logout → connect MetaMask → set role → buyer buat order → seller accept → warehouse pack + upload evidence → courier ship & deliver → buyer confirm → escrow cair → cancel sebelum accepted → refund → cancel setelah accepted ditolak → evidence tersimpan & tampil).
11. (Opsional) Tutup sepenuhnya Brave jika ingin uji UI browser melalui alat otomatisasi; atau buka browser manual dan lakukan langkah di atas.

Catatan: project stabil untuk demo lokal, belum dikatakan sepenuhnya berfungsi end-to-end hingga langkah 10 selesai dilakukan user pada laptopnya sendiri.