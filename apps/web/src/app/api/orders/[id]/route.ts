import { NextResponse } from "next/server";
import { getPool, errorMessage } from "@/lib/db";
import { getSession, getUserWallet } from "@/lib/auth-local";
import { fetchOrder, isContractConfigured } from "@/lib/chain";
import type { OrderEvidenceRow, OrderMetadataRow } from "@/lib/orders/types";
import { evidenceFileUrl } from "@/lib/evidence-storage";

export const dynamic = "force-dynamic";

type Parties = { buyer: string; seller: string; warehouse: string; courier: string };

function metadataParties(row: OrderMetadataRow): Parties {
  return {
    buyer: row.buyer_address,
    seller: row.seller_address,
    warehouse: row.warehouse_address,
    courier: row.courier_address,
  };
}

/** GET /api/orders/[id] — metadata + bukti milik satu order. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak aktif. Silakan login." }, { status: 401 });
  }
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

    // Pihak order: dari on-chain. RPC gagal → fallback metadata + console.warn.
    let parties: Parties | null = null;
    if (isContractConfigured) {
      try {
        const onChain = await fetchOrder(orderId);
        if (onChain) {
          parties = {
            buyer: onChain.buyer,
            seller: onChain.seller,
            warehouse: onChain.warehouse,
            courier: onChain.courier,
          };
        }
      } catch (error) {
        console.warn(`[orders/${orderId}] fetchOrder gagal, fallback ke metadata:`, error);
      }
    }
    if (!parties && metadata) parties = metadataParties(metadata);

    // Wallet user dari DB berdasarkan session.id — JWT bisa basi.
    const wallet = await getUserWallet(session.id);
    const sessionWithWallet = { role: session.role, wallet_address: wallet };

    const entitled = session.role === "admin" || (parties ? canSeePrivate(sessionWithWallet, parties) : false);
    const sanitized = metadata
      ? sanitizeOrderMetadata(metadata, sessionWithWallet, parties ?? metadataParties(metadata))
      : null;
    const evidence = (evidenceRows as OrderEvidenceRow[]).map((e) =>
      entitled ? { ...e, file_path: evidenceFileUrl(e.id) } : { ...e, file_path: undefined }
    );

    return NextResponse.json({
      metadata: sanitized,
      evidence,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `Gagal membaca data order dari MySQL: ${errorMessage(error)}` },
      { status: 500 }
    );
  }
}

const PRIVATE_FIELDS = [
  "recipient_name",
  "recipient_phone",
  "address_line",
  "city",
  "province",
  "postal_code",
  "notes",
] as const;

function canSeePrivate(
  session: { role: string; wallet_address?: string | null },
  parties: Parties
): boolean {
  if (session.role === "admin") return true;
  const wallet = (session.wallet_address ?? "").toLowerCase();
  if (!wallet) return false;
  return (
    parties.buyer.toLowerCase() === wallet ||
    parties.seller.toLowerCase() === wallet ||
    parties.warehouse.toLowerCase() === wallet ||
    parties.courier.toLowerCase() === wallet
  );
}

function sanitizeOrderMetadata(
  row: OrderMetadataRow,
  session: { role: string; wallet_address?: string | null },
  parties: Parties
) {
  const entitled = canSeePrivate(session, parties);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (PRIVATE_FIELDS.includes(key as typeof PRIVATE_FIELDS[number])) {
      if (entitled) out[key] = value;
    } else {
      out[key] = value;
    }
  }
  return out;
}
