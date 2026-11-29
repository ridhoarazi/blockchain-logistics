/**
 * Helper untuk JWT secret yang konsisten di seluruh aplikasi.
 *
 * Baca dari process.env.JWT_SECRET. Di production, secret wajib diisi
 * dan minimal 32 karakter. Di development, fallback diizinkan dengan
 * peringatan di console agar tidak accidentally commit secret asli.
 */
import { createHash } from "node:crypto";

const DEFAULT_DEV_SECRET = "dev-secret-change-in-production";

export function getJwtSecret(): Uint8Array {
  const raw = process.env.JWT_SECRET;

  if (process.env.NODE_ENV === "production") {
    if (!raw || raw.trim().length === 0) {
      throw new Error("JWT_SECRET wajib diisi di production.");
    }
    if (raw.trim().length < 32) {
      throw new Error("JWT_SECRET minimal 32 karakter di production.");
    }
    return new TextEncoder().encode(raw.trim());
  }

  // Development: fallback diizinkan dengan peringatan.
  if (!raw || raw.trim().length === 0) {
    console.warn(
      "[jwt-secret] JWT_SECRET tidak diisi, menggunakan fallback development. " +
        "Jangan gunakan di production. Generate: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
    );
    return new TextEncoder().encode(DEFAULT_DEV_SECRET);
  }

  if (raw.trim() === DEFAULT_DEV_SECRET) {
    console.warn(
      "[jwt-secret] JWT_SECRET menggunakan nilai default development. Ganti dengan secret acak untuk production."
    );
  }

  return new TextEncoder().encode(raw.trim());
}

/**
 * Hash SHA-256 dari secret untuk digunakan sebagai kunci sinkron di beberapa
 * modul yang memerlukan representasi deterministik (opsional).
 */
export function getJwtSecretHash(): string {
  const secret = getJwtSecret();
  return createHash("sha256").update(secret).digest("hex");
}
