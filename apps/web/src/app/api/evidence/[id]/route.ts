import { NextResponse } from "next/server";
import { getPool, errorMessage } from "@/lib/db";
import { getSession } from "@/lib/auth-local";

export const dynamic = "force-dynamic";

/** PATCH /api/evidence/[id] — simpan tx hash setelah transaksi on-chain berhasil. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak aktif. Silakan login." }, { status: 401 });
  }
  const { id } = await params;
  const evidenceId = Number(id);
  if (!Number.isInteger(evidenceId) || evidenceId <= 0) {
    return NextResponse.json({ error: "ID bukti tidak valid." }, { status: 400 });
  }

  let body: { on_chain_tx?: unknown };
  try {
    body = (await request.json()) as { on_chain_tx?: unknown };
  } catch {
    return NextResponse.json({ error: "Body harus JSON." }, { status: 400 });
  }

  const tx = body.on_chain_tx;
  if (typeof tx !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(tx)) {
    return NextResponse.json({ error: "on_chain_tx harus hash transaksi 0x + 64 hex." }, { status: 400 });
  }

  try {
    const pool = getPool();
    const [result] = await pool.execute("update order_evidence set on_chain_tx = ? where id = ?", [
      tx,
      evidenceId,
    ]);
    const affected = (result as { affectedRows: number }).affectedRows;
    if (affected === 0) {
      return NextResponse.json({ error: "Bukti tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, id: evidenceId, on_chain_tx: tx });
  } catch (error) {
    return NextResponse.json(
      { error: `Gagal menyimpan tx hash: ${errorMessage(error)}` },
      { status: 500 }
    );
  }
}
