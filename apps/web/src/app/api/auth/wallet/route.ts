import { NextResponse } from "next/server";
import { verifyMessage } from "ethers";
import {
  getSession,
  getUserWallet,
  isWalletUsedByOtherUser,
  updateWalletAddress,
} from "@/lib/auth-local";
import { getAndConsumeNonce } from "@/lib/wallet-nonce";

export const dynamic = "force-dynamic";

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

/**
 * POST /api/auth/wallet
 * Body: { address, signature }
 *
 * Alur:
 * 1. Wajib sesi (401).
 * 2. Ambil nonce milik user.id, pakai sekali lalu hapus (400 jika tidak ada).
 * 3. Recover alamat dari signature atas pesan nonce (ethers.verifyMessage).
 * 4. Alamat hasil recover harus sama dengan `address` (case-insensitive) → 400.
 * 5. Tolak 409 jika alamat sudah dipakai user lain (UNIQUE index di DB).
 * 6. Simpan lowercase lewat updateWalletAddress().
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak aktif. Silakan login." }, { status: 401 });
  }

  let body: { address?: unknown; signature?: unknown };
  try {
    body = (await request.json()) as { address?: unknown; signature?: unknown };
  } catch {
    return NextResponse.json({ error: "Body harus JSON." }, { status: 400 });
  }

  const address = typeof body.address === "string" ? body.address.trim() : "";
  const signature = typeof body.signature === "string" ? body.signature.trim() : "";

  if (!ADDRESS_RE.test(address)) {
    return NextResponse.json({ error: "address tidak valid (0x + 40 hex)." }, { status: 400 });
  }
  if (!signature) {
    return NextResponse.json({ error: "signature wajib diisi." }, { status: 400 });
  }

  const nonce = getAndConsumeNonce(session.id);
  if (!nonce) {
    return NextResponse.json(
      { error: "Nonce tidak ditemukan atau sudah kedaluwarsa. Minta nonce baru." },
      { status: 400 }
    );
  }

  const message = `Tautkan wallet ke Blockchain Logistics. Nonce: ${nonce}`;

  let recovered: string;
  try {
    recovered = verifyMessage(message, signature);
  } catch {
    return NextResponse.json({ error: "Tanda tangan tidak valid." }, { status: 400 });
  }

  if (recovered.toLowerCase() !== address.toLowerCase()) {
    return NextResponse.json(
      { error: "Alamat hasil verifikasi tanda tangan tidak cocok dengan address." },
      { status: 400 }
    );
  }

  if (await isWalletUsedByOtherUser(recovered, session.id)) {
    return NextResponse.json(
      { error: "Wallet ini sudah ditautkan ke akun lain." },
      { status: 409 }
    );
  }

  await updateWalletAddress(session.id, recovered);
  const saved = await getUserWallet(session.id);

  return NextResponse.json({ ok: true, wallet_address: saved });
}
