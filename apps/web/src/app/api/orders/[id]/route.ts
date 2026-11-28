import { NextResponse } from "next/server";
import { getPool, errorMessage } from "@/lib/db";
import type { OrderEvidenceRow, OrderMetadataRow } from "@/lib/orders/types";

export const dynamic = "force-dynamic";

/** GET /api/orders/[id] — metadata + bukti milik satu order. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "ID order tidak valid." }, { status: 400 });
  }

  try {
    const pool = getPool();
    const [metaRows] = await pool.query("select * from order_metadata where order_id = ?", [orderId]);
    const [evidenceRows] = await pool.query(
      "select * from order_evidence where order_id = ? order by id asc",
      [orderId]
    );
    const metadata = ((metaRows as OrderMetadataRow[])[0] ?? null) as OrderMetadataRow | null;
    return NextResponse.json({
      metadata,
      evidence: evidenceRows as OrderEvidenceRow[],
    });
  } catch (error) {
    return NextResponse.json(
      { error: `Gagal membaca data order dari MySQL: ${errorMessage(error)}` },
      { status: 500 }
    );
  }
}
