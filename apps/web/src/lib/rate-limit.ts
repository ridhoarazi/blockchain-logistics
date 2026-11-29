/**
 * In-memory rate limiter untuk endpoint auth (login, signup).
 *
 * Dua lapis batas dalam jendela 15 menit:
 *   1. Per IP + email  : maks 10 percobaan (mencegah brute force akun tertentu).
 *   2. Per IP saja     : maks 30 percobaan (mencegah satu sumber menyapu banyak email).
 *
 * CATATAN KEAMANAN — header forwarded:
 *   `x-forwarded-for` / `x-real-ip` HANYA dipercaya jika env TRUST_PROXY=true
 *   (artinya aplikasi memang berada di balik reverse proxy tepercaya yang
 *   menimpa header tersebut). Tanpa TRUST_PROXY, nilai header itu bisa dipalsukan
 *   klien sehingga tidak dipakai; semua request tanpa proxy dianggap satu bucket.
 *
 * CATATAN DEPLOYMENT: implementasi in-memory TIDAK cocok untuk multi-instance.
 * Gunakan store terpusat (Redis, dsb.) untuk production yang sesungguhnya.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number; // timestamp ms
}

const globalForLimit = globalThis as unknown as {
  __rateLimitIpEmail?: Map<string, RateLimitEntry>;
  __rateLimitIp?: Map<string, RateLimitEntry>;
};

function ipEmailMap(): Map<string, RateLimitEntry> {
  if (!globalForLimit.__rateLimitIpEmail) globalForLimit.__rateLimitIpEmail = new Map();
  return globalForLimit.__rateLimitIpEmail;
}

function ipMap(): Map<string, RateLimitEntry> {
  if (!globalForLimit.__rateLimitIp) globalForLimit.__rateLimitIp = new Map();
  return globalForLimit.__rateLimitIp;
}

const MAX_ATTEMPTS = 10; // per IP + email
const IP_MAX_ATTEMPTS = 30; // per IP saja
const WINDOW_MS = 15 * 60 * 1000; // 15 menit

/** Normalisasi email: trim dan lowercase. */
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Dapatkan client IP dari request.
 *
 * Hanya percaya header proxy jika TRUST_PROXY=true. Next.js `Request` tidak
 * mengekspos alamat socket, sehingga tanpa proxy tepercaya semua request
 * diperlakukan sebagai satu bucket "local" (cukup untuk dev / single-host).
 */
function getClientIp(req: Request): string {
  if (process.env.TRUST_PROXY === "true") {
    const forwarded = req.headers.get("x-forwarded-for");
    if (forwarded) {
      // Format: "client, proxy1, proxy2" — ambil IP klien pertama.
      return forwarded.split(",")[0].trim();
    }
    const realIp = req.headers.get("x-real-ip");
    if (realIp) {
      return realIp.trim();
    }
  }
  return "local";
}

/** Bersihkan entry kedaluwarsa agar Map tidak terus membesar. */
function cleanupExpired(): void {
  const now = Date.now();
  for (const map of [ipEmailMap(), ipMap()]) {
    for (const [key, entry] of map.entries()) {
      if (entry.resetAt < now) {
        map.delete(key);
      }
    }
  }
}

/** Baca counter saat ini; reset jika jendela sudah lewat. */
function current(map: Map<string, RateLimitEntry>, key: string, now: number): RateLimitEntry {
  const existing = map.get(key);
  if (!existing || existing.resetAt < now) {
    return { count: 0, resetAt: now + WINDOW_MS };
  }
  return existing;
}

/**
 * Cek rate limit TANPA mencatat percobaan (read-only).
 * Returns: { allowed, remaining, resetAt, retryAfter?, limit? }
 */
export function checkRateLimit(req: Request, email: string): {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfter?: number;
  limit?: "ip+email" | "ip";
} {
  cleanupExpired();

  const ip = getClientIp(req);
  const emailKey = `${ip}:${normalizeEmail(email)}`;
  const now = Date.now();

  const emailEntry = current(ipEmailMap(), emailKey, now);
  const ipEntry = current(ipMap(), ip, now);

  // Lapis 1: per IP + email.
  if (emailEntry.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: emailEntry.resetAt,
      retryAfter: Math.ceil((emailEntry.resetAt - now) / 1000),
      limit: "ip+email",
    };
  }

  // Lapis 2: per IP saja.
  if (ipEntry.count >= IP_MAX_ATTEMPTS) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: ipEntry.resetAt,
      retryAfter: Math.ceil((ipEntry.resetAt - now) / 1000),
      limit: "ip",
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, MAX_ATTEMPTS - emailEntry.count),
    resetAt: emailEntry.resetAt,
  };
}

/**
 * Catat percobaan GAGAL — increment kedua bucket.
 */
export function recordFailedAttempt(req: Request, email: string): void {
  const ip = getClientIp(req);
  const emailKey = `${ip}:${normalizeEmail(email)}`;
  const now = Date.now();

  const emailEntry = current(ipEmailMap(), emailKey, now);
  const ipEntry = current(ipMap(), ip, now);

  ipEmailMap().set(emailKey, { count: emailEntry.count + 1, resetAt: emailEntry.resetAt });
  ipMap().set(ip, { count: ipEntry.count + 1, resetAt: ipEntry.resetAt });
}

/**
 * Hapus bucket IP+email saat login sukses.
 * Bucket per-IP tidak direset (hanya menghitung gagal).
 */
export function resetKey(req: Request, email: string): void {
  const ip = getClientIp(req);
  const emailKey = `${ip}:${normalizeEmail(email)}`;
  ipEmailMap().delete(emailKey);
}