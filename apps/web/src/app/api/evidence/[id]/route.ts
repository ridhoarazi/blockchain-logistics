import { NextResponse } from "next/server";
import { Interface } from "ethers";
import { getPool, errorMessage } from "@/lib/db";
import { getSession, getUserWallet } from "@/lib/auth-local";
import { CONTRACT_ADDRESS, getReadProvider, isContractConfigured } from "@/lib/chain";
import { LogisticsABI } from "@/lib/abi";
import type { OrderEvidenceRow } from "@/lib/orders/types";

export const dynamic = "force-dynamic";

const iface = new Interface(LogisticsABI as unknown as string[]);

/** PATCH /api/evidence/[id] — simpan tx hash setelah transaksi on-chain berhasil. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const evidenceId = Number((await params).id);
  if (!Number.isInteger(evidenceId) || evidenceId <= 0) {
    return NextResponse.json({ error: "ID evidence tidak valid." }, { status: 400 });
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak aktif. Silakan login." }, { status: 401 });
  }

  let body: { on_chain_tx?: string; stage?: string; file_path?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body harus berupa JSON." }, { status: 400 });
  }

  const pool = getPool();
  const [rows] = await pool.query("select * from order_evidence where id = ?", [evidenceId]);
  const evidence = (rows as OrderEvidenceRow[])[0];
  if (!evidence) {
    return NextResponse.json({ error: "Bukti tidak ditemukan." }, { status: 404 });
  }

  // Wallet diambil dari DB berdasarkan session.id — JWT bisa basi.
  const wallet = await getUserWallet(session.id);
  const isOwner =
    session.role === "admin" ||
    (!!wallet && wallet.toLowerCase() === evidence.uploader_address.toLowerCase());
  if (!isOwner) {
    return NextResponse.json({ error: "Anda bukan pemilik bukti ini." }, { status: 403 });
  }

  // Jika transaksi on-chain sudah terisi, tolak perubahan (409).
  if (evidence.on_chain_tx) {
    return NextResponse.json(
      { error: "Bukti sudah memiliki transaksi on-chain. Tidak dapat diubah." },
      { status: 409 }
    );
  }

  const tx = body.on_chain_tx;
  if (typeof tx !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(tx)) {
    return NextResponse.json({ error: "on_chain_tx harus hash transaksi 0x + 64 hex." }, { status: 400 });
  }

  // Validasi tx hash nyata: harus ada receipt dan tujuannya kontrak Logistics.
  if (!isContractConfigured) {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_CONTRACT_ADDRESS belum dikonfigurasi." },
      { status: 500 }
    );
  }
  let receipt: Awaited<ReturnType<ReturnType<typeof getReadProvider>["getTransactionReceipt"]>>;
  try {
    receipt = await getReadProvider().getTransactionReceipt(tx);
  } catch (error) {
    return NextResponse.json(
      { error: `Gagal membaca receipt transaksi: ${errorMessage(error)}` },
      { status: 502 }
    );
  }
  if (!receipt) {
    return NextResponse.json(
      { error: "Transaksi tidak ditemukan di blockchain (receipt null)." },
      { status: 422 }
    );
  }

  // 2) Transaksi harus sukses.
  if (receipt.status !== 1) {
    return NextResponse.json(
      { error: "Transaksi gagal (receipt.status bukan 1)." },
      { status: 422 }
    );
  }

  // 3) Tujuan transaksi harus kontrak Logistics.
  if (!receipt.to || receipt.to.toLowerCase() !== CONTRACT_ADDRESS.toLowerCase()) {
    return NextResponse.json(
      { error: "Transaksi bukan transaksi ke kontrak Logistics." },
      { status: 422 }
    );
  }

  // 4) Pengirim transaksi harus wallet pemilik bukti (uploader).
  if (receipt.from.toLowerCase() !== evidence.uploader_address.toLowerCase()) {
    return NextResponse.json(
      {
        error: `Pengirim transaksi (${receipt.from}) bukan wallet pemilik bukti (${evidence.uploader_address}).`,
      },
      { status: 422 }
    );
  }

  // 5) Harus ada event OrderUpdated dari kontrak dengan id = order_id bukti dan
  //    evidenceHash = sha256 bukti (parse log via Interface dari LogisticsABI).
  const expectedHash = evidence.sha256.toLowerCase();
  const matched = receipt.logs.some((log) => {
    if (log.address.toLowerCase() !== CONTRACT_ADDRESS.toLowerCase()) return false;
    let parsed;
    try {
      parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
    } catch {
      return false;
    }
    if (!parsed || parsed.name !== "OrderUpdated") return false;
    const id = parsed.args.id as bigint;
    const evidenceHash = String(parsed.args.evidenceHash).toLowerCase();
    return id === BigInt(evidence.order_id) && evidenceHash === expectedHash;
  });
  if (!matched) {
    return NextResponse.json(
      {
        error:
          "Tidak ada event OrderUpdated dengan id dan evidenceHash yang cocok dengan bukti ini pada transaksi tersebut.",
      },
      { status: 422 }
    );
  }

  try {
    const [result] = await pool.execute("update order_evidence set on_chain_tx = ? where id = ?", [
      tx.toLowerCase(),
      evidenceId,
    ]);
    const affected = (result as { affectedRows: number }).affectedRows;
    if (affected === 0) {
      return NextResponse.json({ error: "Bukti tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, id: evidenceId, on_chain_tx: tx.toLowerCase() });
  } catch (error) {
    return NextResponse.json(
      { error: `Gagal menyimpan tx hash: ${errorMessage(error)}` },
      { status: 500 }
    );
  }
}
