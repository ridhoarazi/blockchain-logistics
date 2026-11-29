import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getSession } from "@/lib/auth-local";
import { setNonce } from "@/lib/wallet-nonce";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/wallet/nonce
 * Wajib sesi. Membuat nonce acak (UUID) dengan TTL 5 menit, disimpan in-memory
 * per user.id. Pesan yang harus ditandatangani user dikembalikan apa adanya.
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak aktif. Silakan login." }, { status: 401 });
  }

  const nonce = randomUUID();
  setNonce(session.id, nonce);
  const message = `Tautkan wallet ke Blockchain Logistics. Nonce: ${nonce}`;

  return NextResponse.json({ nonce, message });
}
