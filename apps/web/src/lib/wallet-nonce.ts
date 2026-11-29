/**
 * In-memory nonce store for wallet linking.
 * Key: userId (number), Value: { nonce: string, expiresAt: number }
 * TTL: 5 minutes.
 */
interface NonceEntry {
  nonce: string;
  expiresAt: number;
}

const globalForNonce = globalThis as unknown as { __nonceMap?: Map<number, NonceEntry> };

function nonceMap(): Map<number, NonceEntry> {
  if (!globalForNonce.__nonceMap) globalForNonce.__nonceMap = new Map<number, NonceEntry>();
  return globalForNonce.__nonceMap;
}
const TTL_MS = 5 * 60 * 1000; // 5 menit

export function setNonce(userId: number, nonce: string): void {
  cleanupExpired();
  nonceMap().set(userId, { nonce, expiresAt: Date.now() + TTL_MS });
}

export function getAndConsumeNonce(userId: number): string | null {
  cleanupExpired();
  const entry = nonceMap().get(userId);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    nonceMap().delete(userId);
    return null;
  }
  nonceMap().delete(userId); // sekali pakai
  return entry.nonce;
}

export function hasPendingNonce(userId: number): boolean {
  cleanupExpired();
  return nonceMap().has(userId);
}

function cleanupExpired(): void {
  const now = Date.now();
  for (const [userId, entry] of nonceMap().entries()) {
    if (entry.expiresAt < now) nonceMap().delete(userId);
  }
}