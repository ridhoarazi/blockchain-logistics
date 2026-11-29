import bcrypt from "bcrypt";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getPool } from "@/lib/db";
import { getJwtSecret } from "@/lib/jwt-secret";

const JWT_SECRET = getJwtSecret();

const COOKIE_NAME = "bl-session";

export interface SessionUser {
  id: number;
  email: string;
  role: "admin" | "buyer" | "seller" | "warehouse" | "courier";
  wallet_address?: string | null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSession(user: SessionUser): Promise<string> {
  const token = await new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(JWT_SECRET);
  return token;
}

export async function verifySession(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as SessionUser;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySession(token);
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: "/",
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Validasi kredensial di sisi server (bukan hanya di form). */
export function validateCredentials(
  email: unknown,
  password: unknown
): { error: string } | { email: string; password: string } {
  if (typeof email !== "string" || typeof password !== "string") {
    return { error: "Email dan password wajib diisi" };
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail.length === 0 || normalizedEmail.length > 190) {
    return { error: "Email tidak valid" };
  }
  if (!EMAIL_RE.test(normalizedEmail)) {
    return { error: "Format email tidak valid" };
  }
  if (password.length < 6) {
    return { error: "Password minimal 6 karakter" };
  }
  if (password.length > 72) {
    // bcrypt hanya memakai 72 byte pertama
    return { error: "Password maksimal 72 karakter" };
  }
  return { email: normalizedEmail, password };
}

export async function signup(
  email: string,
  password: string,
  role: SessionUser["role"]
): Promise<{ user: SessionUser } | { error: string }> {
  const pool = getPool();
  const normalizedEmail = email.trim().toLowerCase();
  const [existing] = await pool.execute(
    "SELECT id FROM users WHERE email = ?",
    [normalizedEmail]
  );
  if ((existing as Array<{ id: number }>).length > 0) {
    return { error: "Email sudah terdaftar. Silakan login." };
  }

  const passwordHash = await hashPassword(password);
  try {
    const [result] = await pool.execute(
      "INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)",
      [normalizedEmail, passwordHash, role]
    );
    const insertId = (result as { insertId: number }).insertId;
    const user: SessionUser = { id: insertId, email: normalizedEmail, role, wallet_address: null };
    return { user };
  } catch (e) {
    // Balapan dua request signup dengan email sama → unique index menolak.
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") {
      return { error: "Email sudah terdaftar. Silakan login." };
    }
    throw e;
  }
}

export async function login(
  email: string,
  password: string
): Promise<{ user: SessionUser } | { error: string }> {
  const pool = getPool();
  const [rows] = await pool.execute(
    "SELECT id, email, password_hash, role, wallet_address FROM users WHERE email = ?",
    [email.trim().toLowerCase()]
  );
  const users = rows as Array<{ id: number; email: string; password_hash: string; role: string; wallet_address: string | null }>;
  if (users.length === 0) {
    return { error: "Email atau password salah" };
  }
  const user = users[0];
  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return { error: "Email atau password salah" };
  }
  const sessionUser: SessionUser = {
    id: user.id,
    email: user.email,
    role: user.role as SessionUser["role"],
    wallet_address: user.wallet_address,
  };
  return { user: sessionUser };
}

export async function updateWalletAddress(userId: number, walletAddress: string) {
  const pool = getPool();
  await pool.execute(
    "UPDATE users SET wallet_address = ? WHERE id = ?",
    [walletAddress.toLowerCase(), userId]
  );
}

/**
 * Wallet user dibaca dari DB berdasarkan user id.
 * JANGAN pakai session.wallet_address dari payload JWT — JWT bisa basi setelah
 * wallet ditautkan/diubah; DB adalah sumber kebenaran.
 */
export async function getUserWallet(userId: number): Promise<string | null> {
  const pool = getPool();
  const [rows] = await pool.execute(
    "SELECT wallet_address FROM users WHERE id = ?",
    [userId]
  );
  const users = rows as Array<{ wallet_address: string | null }>;
  return users[0]?.wallet_address ?? null;
}

/** Cek apakah wallet sudah dipakai user lain (case-insensitive). */
export async function isWalletUsedByOtherUser(
  walletAddress: string,
  userId: number
): Promise<boolean> {
  const pool = getPool();
  const [rows] = await pool.execute(
    "SELECT id FROM users WHERE LOWER(wallet_address) = ? AND id <> ?",
    [walletAddress.toLowerCase(), userId]
  );
  return (rows as Array<{ id: number }>).length > 0;
}

export async function getUserByWallet(walletAddress: string): Promise<SessionUser | null> {
  const pool = getPool();
  const [rows] = await pool.execute(
    "SELECT id, email, role, wallet_address FROM users WHERE wallet_address = ?",
    [walletAddress.toLowerCase()]
  );
  const users = rows as Array<{ id: number; email: string; password_hash: string; role: string; wallet_address: string | null }>;
  if (users.length === 0) return null;
  const u = users[0];
  return { id: u.id, email: u.email, role: u.role as SessionUser["role"], wallet_address: u.wallet_address };
}