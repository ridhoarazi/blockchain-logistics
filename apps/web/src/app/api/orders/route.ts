import { NextResponse } from "next/server";
import { getPool, errorMessage } from "@/lib/db";
import { getSession, getUserWallet } from "@/lib/auth-local";
import { fetchOrder, fetchAllOrders, isContractConfigured } from "@/lib/chain";
import { isAddress, isUintString, type OrderMetadataRow } from "@/lib/orders/types";

export const dynamic = "force-dynamic";

const MAX_ITEMS = 200;

type Parties = { buyer: string; seller: string; warehouse: string; courier: string };

function metadataParties(row: OrderMetadataRow): Parties {
  return {
    buyer: row.buyer_address,
    seller: row.seller_address,
    warehouse: row.warehouse_address,
    courier: row.courier_address,
  };
}

/** GET /api/orders?ids=1,2,3 — metadata order dari MySQL. Tanpa `ids` = 200 terbaru. */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak aktif. Silakan login." }, { status: 401 });
  }
  const idsParam = new URL(request.url).searchParams.get("ids");
  try {
    const pool = getPool();
    let rows: OrderMetadataRow[];

    if (idsParam) {
      const ids = idsParam
        .split(",")
        .map((v) => Number(v.trim()))
        .filter((v) => Number.isInteger(v) && v > 0)
        .slice(0, MAX_ITEMS);
      if (ids.length === 0) return NextResponse.json([]);
      const placeholders = ids.map(() => "?").join(",");
      const [result] = await pool.query(
        `select * from order_metadata where order_id in (${placeholders})`,
        ids
      );
      rows = result as OrderMetadataRow[];
    } else {
      const [result] = await pool.query(
        "select * from order_metadata order by order_id desc limit ?",
        [MAX_ITEMS]
      );
      rows = result as OrderMetadataRow[];
    }

    // Peta alamat on-chain: orderId → 4 pihak. RPC gagal = fallback metadata.
    const onChainMap = new Map<number, Parties>();
    let rpcFailed = false;
    if (isContractConfigured) {
      try {
        const all = await fetchAllOrders();
        for (const o of all) {
          onChainMap.set(o.id, {
            buyer: o.buyer,
            seller: o.seller,
            warehouse: o.warehouse,
            courier: o.courier,
          });
        }
      } catch (error) {
        rpcFailed = true;
        console.warn("[orders/GET] fetchAllOrders gagal, fallback ke metadata:", error);
      }
    }

    // Wallet user dari DB berdasarkan session.id — JWT bisa basi.
    const wallet = await getUserWallet(session.id);
    const sessionWithWallet = { role: session.role, wallet_address: wallet };

    const sanitized = rows.map((row) => {
      const onChain = onChainMap.get(row.order_id);
      if (onChain) return sanitizeOrderMetadata(row, sessionWithWallet, onChain);
      if (rpcFailed || !isContractConfigured) {
        return sanitizeOrderMetadata(row, sessionWithWallet, metadataParties(row));
      }
      // RPC sukses tapi order tidak ada on-chain: jangan anggap pihak.
      return sanitizeOrderMetadata(row, sessionWithWallet, {
        buyer: "",
        seller: "",
        warehouse: "",
        courier: "",
      });
    });
    return NextResponse.json(sanitized);
  } catch (error) {
    return NextResponse.json(
      { error: `Gagal membaca metadata dari MySQL: ${errorMessage(error)}` },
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
      // else: omit private field
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** POST /api/orders — simpan metadata off-chain setelah transaksi buy() berhasil. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak aktif. Silakan login." }, { status: 401 });
  }

  const wallet = await getUserWallet(session.id);
  if (!wallet) {
    return NextResponse.json(
      { error: "Wallet belum tertaut. Tautkan wallet terlebih dahulu." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Body harus JSON." }, { status: 400 });
  }

  const orderId = Number(body.order_id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "order_id tidak valid." }, { status: 400 });
  }

  const addressFields = ["buyer_address", "seller_address", "warehouse_address", "courier_address"] as const;
  for (const field of addressFields) {
    if (!isAddress(body[field])) {
      return NextResponse.json({ error: `${field} tidak valid (0x + 40 hex).` }, { status: 400 });
    }
  }

  const text = (key: string, max: number): string | null => {
    const value = body[key];
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    return trimmed.slice(0, max);
  };

  const itemName = text("item_name", 120);
  if (!itemName) return NextResponse.json({ error: "item_name wajib diisi." }, { status: 400 });

  const amountWei = String(body.amount_wei ?? "");
  if (!isUintString(amountWei)) {
    return NextResponse.json({ error: "amount_wei harus string angka > 0." }, { status: 400 });
  }

  if (!isContractConfigured) {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_CONTRACT_ADDRESS belum dikonfigurasi." },
      { status: 500 }
    );
  }

  let onChain;
  try {
    onChain = await fetchOrder(orderId);
  } catch (error) {
    return NextResponse.json(
      { error: `Gagal membaca order on-chain: ${errorMessage(error)}` },
      { status: 502 }
    );
  }
  if (!onChain || onChain.status === 0) {
    return NextResponse.json(
      { error: `Order #${orderId} tidak ada on-chain (status None).` },
      { status: 404 }
    );
  }

  if (session.role !== "admin" && wallet.toLowerCase() !== onChain.buyer.toLowerCase()) {
    return NextResponse.json(
      { error: "Anda bukan buyer on-chain untuk order ini." },
      { status: 403 }
    );
  }

  const eq = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (
    !eq(body.buyer_address as string, onChain.buyer) ||
    !eq(body.seller_address as string, onChain.seller) ||
    !eq(body.warehouse_address as string, onChain.warehouse) ||
    !eq(body.courier_address as string, onChain.courier)
  ) {
    return NextResponse.json(
      { error: "buyer/seller/warehouse/courier_address tidak cocok dengan data on-chain." },
      { status: 422 }
    );
  }
  if (String(onChain.amount) !== amountWei) {
    return NextResponse.json(
      { error: "amount_wei tidak cocok dengan data on-chain." },
      { status: 422 }
    );
  }

  const recipientName = text("recipient_name", 120) ?? "Penerima";
  const addressLine = text("address_line", 255) ?? "-";

  try {
    const pool = getPool();
    await pool.execute(
      `insert into order_metadata
         (order_id, buyer_address, seller_address, warehouse_address, courier_address,
          item_name, item_description, item_category, amount_wei,
          recipient_name, recipient_phone, address_line, city, province, postal_code, notes)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        onChain.buyer,
        onChain.seller,
        onChain.warehouse,
        onChain.courier,
        itemName,
        text("item_description", 1000),
        text("item_category", 60),
        String(onChain.amount),
        recipientName,
        text("recipient_phone", 40),
        addressLine,
        text("city", 80),
        text("province", 80),
        text("postal_code", 20),
        text("notes", 500),
      ]
    );

    return NextResponse.json({ ok: true, order_id: orderId }, { status: 201 });
  } catch (error) {
    const message = errorMessage(error);
    const duplicate = /ER_DUP_ENTRY|Duplicate entry/i.test(message);
    return NextResponse.json(
      {
        error: duplicate
          ? `Metadata untuk order #${orderId} sudah ada.`
          : `Gagal menyimpan metadata ke MySQL: ${message}`,
      },
      { status: duplicate ? 409 : 500 }
    );
  }
}
