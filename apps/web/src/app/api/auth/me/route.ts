import { NextResponse } from "next/server";
import { getSession, getUserWallet } from "@/lib/auth-local";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/me
 * Mengembalikan user sesi + wallet_address TERBARU dari DB (bukan dari JWT,
 * karena JWT bisa basi setelah wallet ditautkan).
 */
export async function GET() {
  const user = await getSession();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const wallet = await getUserWallet(user.id);
  return NextResponse.json({ user: { ...user, wallet_address: wallet } });
}