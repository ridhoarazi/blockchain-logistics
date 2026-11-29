import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { getPool, errorMessage } from "@/lib/db";
import { getSession, getUserWallet } from "@/lib/auth-local";
import { fetchOrder, isContractConfigured } from "@/lib/chain";
import { resolveEvidencePath } from "@/lib/evidence-storage";
import type { OrderEvidenceRow, OrderMetadataRow } from "@/lib/orders/types";

export const dynamic = "force-dynamic";

type Parties = { buyer: string; seller: string; warehouse: string; courier: string };

function walletInParties(wallet: string | null, parties: Parties): boolean {
  if (!wallet) return false;
  const w = wallet.toLowerCase();
  return (
    parties.buyer.toLowerCase() === w ||
    parties.seller.toLowerCase() === w ||
    parties.warehouse.toLowerCase() === w ||
    parties.courier.toLowerCase() === w
  );
}

/**
 * GET /api/evidence/file/[id]
 *
 * Menyajikan file bukti dari storage privat (di luar public/). Wajib sesi.
 * Hanya admin atau wallet (dari DB, bukan JWT) yang termasuk salah satu dari
 * 4 pihak order (alamat on-chain; fallback metadata bila RPC gagal).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const evidenceId = Number((await params).id);
  if (!Number.isInteger(evidenceId) || evidenceId <= 0) {
    return NextResponse.json({ error: "ID evidence tidak valid." }, { status: 400 });
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak aktif. Silakan login." }, { status: 401 });
  }

  let evidence: OrderEvidenceRow | undefined;
  let metadata: OrderMetadataRow | null = null;
  try {
    const pool = getPool();
    const [rows] = await pool.query("select * from order_evidence where id = ?", [evidenceId]);
    evidence = (rows as OrderEvidenceRow[])[0];
    if (evidence) {
      const [metaRows] = await pool.query("select * from order_metadata where order_id = ?", [
        evidence.order_id,
      ]);
      metadata = ((metaRows as OrderMetadataRow[])[0] ?? null) as OrderMetadataRow | null;
    }
  } catch (error) {
    return NextResponse.json(
      { error: `Gagal membaca data bukti: ${errorMessage(error)}` },
      { status: 500 }
    );
  }
  if (!evidence) {
    return NextResponse.json({ error: "Bukti tidak ditemukan." }, { status: 404 });
  }

  // Pihak order: sumber utama on-chain, fallback metadata bila RPC gagal.
  let parties: Parties | null = null;
  if (isContractConfigured) {
    try {
      const onChain = await fetchOrder(evidence.order_id);
      if (onChain) {
        parties = {
          buyer: onChain.buyer,
          seller: onChain.seller,
          warehouse: onChain.warehouse,
          courier: onChain.courier,
        };
      }
    } catch (error) {
      console.warn(`[evidence/file/${evidenceId}] fetchOrder gagal, fallback metadata:`, error);
    }
  }
  if (!parties && metadata) {
    parties = {
      buyer: metadata.buyer_address,
      seller: metadata.seller_address,
      warehouse: metadata.warehouse_address,
      courier: metadata.courier_address,
    };
  }

  const wallet = await getUserWallet(session.id);
  const entitled =
    session.role === "admin" || (parties ? walletInParties(wallet, parties) : false);
  if (!entitled) {
    return NextResponse.json(
      { error: "Anda bukan pihak order ini. Akses file bukti ditolak." },
      { status: 403 }
    );
  }

  const absolutePath = resolveEvidencePath(evidence.file_path);
  if (!absolutePath) {
    return NextResponse.json({ error: "Path file bukti tidak valid." }, { status: 500 });
  }

  let buffer: Buffer;
  try {
    buffer = await readFile(absolutePath);
  } catch {
    return NextResponse.json({ error: "File bukti tidak ditemukan di penyimpanan." }, { status: 404 });
  }

  const mime = evidence.mime_type?.trim() || "application/octet-stream";
  const safeFileName = (evidence.file_name || `evidence-${evidence.id}`).replace(/["\r\n]/g, "_");

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `inline; filename="${safeFileName}"`,
      "Content-Length": String(buffer.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
