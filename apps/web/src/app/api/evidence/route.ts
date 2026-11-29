import { NextResponse } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { getPool, errorMessage } from "@/lib/db";
import { getSession, getUserWallet } from "@/lib/auth-local";
import { fetchOrder } from "@/lib/chain";
import { isAddress, isStage, type OrderEvidenceRow } from "@/lib/orders/types";
import { evidenceFileUrl, relativeStoragePath, resolveEvidencePath } from "@/lib/evidence-storage";

export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED = new Map<string, string>([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["application/pdf", ".pdf"],
]);

/** Role DB yang berhak upload bukti untuk tiap tahap. */
const STAGE_ROLE = {
  pack: "warehouse",
  ship: "courier",
  deliver: "courier",
  receive: "buyer",
} as const;

function safeName(name: string): string {
  const base = path.basename(name).replace(/[^A-Za-z0-9._-]/g, "_");
  return base.slice(-80) || "bukti";
}

/**
 * POST /api/evidence (multipart/form-data)
 * field: orderId, stage, uploaderAddress, file
 *
 * File disimpan di storage/order-evidence/<orderId>/ (di luar public/) agar
 * hanya bisa diakses lewat GET /api/evidence/file/[id] yang memeriksa sesi.
 * SHA-256 dihitung di server dari byte file yang benar-benar tersimpan, lalu
 * dipakai sebagai evidence hash on-chain.
 */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Body harus multipart/form-data." }, { status: 400 });
  }

  const orderId = Number(form.get("orderId"));
  const stage = form.get("stage");
  const uploaderAddress = form.get("uploaderAddress");
  const file = form.get("file");

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "orderId tidak valid." }, { status: 400 });
  }
  if (!isStage(stage)) {
    return NextResponse.json({ error: "stage harus pack/ship/deliver/receive." }, { status: 400 });
  }
  if (!isAddress(uploaderAddress)) {
    return NextResponse.json({ error: "uploaderAddress tidak valid." }, { status: 400 });
  }

  // Hak akses: session wajib ada dan role DB harus cocok dengan tahap (admin kecuali).
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak aktif. Silakan login." }, { status: 401 });
  }
  const roleDiharapkan = STAGE_ROLE[stage as keyof typeof STAGE_ROLE];
  if (!roleDiharapkan || (session.role !== "admin" && session.role !== roleDiharapkan)) {
    return NextResponse.json(
      { error: `Role ${session.role} tidak berwenang upload bukti tahap "${stage}".` },
      { status: 403 }
    );
  }

  // Wallet user diambil dari DB (bukan JWT — JWT bisa basi).
  const wallet = await getUserWallet(session.id);
  const sessionWallet = (wallet ?? "").toLowerCase();
  if (session.role !== "admin" && sessionWallet !== uploaderAddress.trim().toLowerCase()) {
    return NextResponse.json(
      { error: "Wallet session tidak cocok dengan uploaderAddress." },
      { status: 403 }
    );
  }

  // Pastikan metadata order ada.
  const pool = getPool();
  const [metaRows] = await pool.query("select * from order_metadata where order_id = ?", [orderId]);
  if (Array.isArray(metaRows) && metaRows.length === 0) {
    return NextResponse.json({ error: `Order #${orderId} tidak ditemukan.` }, { status: 404 });
  }
  const orderMeta = (metaRows as Array<{ warehouse_address: string; courier_address: string; buyer_address: string }>)[0];

  // Validasi uploaderAddress harus cocok dengan alamat role yang diharapkan untuk tahap ini.
  const expectedAddressMap = {
    pack: orderMeta.warehouse_address,
    ship: orderMeta.courier_address,
    deliver: orderMeta.courier_address,
    receive: orderMeta.buyer_address,
  } as const;
  const expectedAddress = expectedAddressMap[stage as keyof typeof expectedAddressMap];
  if (expectedAddress && uploaderAddress.trim().toLowerCase() !== expectedAddress.toLowerCase()) {
    return NextResponse.json(
      { error: `uploaderAddress tidak cocok dengan ${STAGE_ROLE[stage as keyof typeof STAGE_ROLE]} address untuk order ini.` },
      { status: 403 }
    );
  }

  // Validasi tambahan: alamat uploader harus cocok dengan data on-chain (sumber kebenaran hak akses).
  let onChain;
  try {
    onChain = await fetchOrder(orderId);
  } catch (error) {
    return NextResponse.json(
      { error: `Gagal membaca data order on-chain: ${errorMessage(error)}` },
      { status: 502 }
    );
  }
  if (!onChain) {
    return NextResponse.json({ error: `Order #${orderId} tidak ditemukan di kontrak.` }, { status: 404 });
  }
  const onChainExpectedMap = {
    pack: onChain.warehouse,
    ship: onChain.courier,
    deliver: onChain.courier,
    receive: onChain.buyer,
  } as const;
  const onChainExpected = onChainExpectedMap[stage as keyof typeof onChainExpectedMap];
  if (
    onChainExpected &&
    uploaderAddress.trim().toLowerCase() !== onChainExpected.toLowerCase()
  ) {
    return NextResponse.json(
      {
        error: `uploaderAddress tidak cocok dengan ${STAGE_ROLE[stage as keyof typeof STAGE_ROLE]} address on-chain untuk order ini.`,
      },
      { status: 403 }
    );
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File bukti wajib diunggah." }, { status: 400 });
  }

  const ext = ALLOWED.get(file.type);
  if (!ext) {
    return NextResponse.json(
      { error: "Tipe file harus JPG, PNG, WEBP, atau PDF." },
      { status: 415 }
    );
  }
  if (file.size <= 0) {
    return NextResponse.json({ error: "File kosong." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Ukuran file maksimal 10 MB." }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  // Validasi magic bytes (isi file) terhadap file.type yang dinyatakan klien.
  // Dicek sebelum hash dihitung dan sebelum file ditulis ke disk.
  const magicOk = (() => {
    const t = file.type;
    if (t === "image/jpeg") {
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (t === "image/png") {
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    }
    if (t === "image/webp") {
      return (
        buffer.length >= 12 &&
        buffer[0] === 0x52 && // 'R'
        buffer[1] === 0x49 && // 'I'
        buffer[2] === 0x46 && // 'F'
        buffer[3] === 0x46 && // 'F'
        buffer[8] === 0x57 && // 'W'
        buffer[9] === 0x45 && // 'E'
        buffer[10] === 0x42 && // 'B'
        buffer[11] === 0x50 // 'P'
      );
    }
    if (t === "application/pdf") {
      return (
        buffer.length >= 5 &&
        buffer[0] === 0x25 && // '%'
        buffer[1] === 0x50 && // 'P'
        buffer[2] === 0x44 && // 'D'
        buffer[3] === 0x46 && // 'F'
        buffer[4] === 0x2d // '-'
      );
    }
    return false;
  })();
  if (!magicOk) {
    return NextResponse.json(
      { error: "Isi file tidak sesuai tipe yang dinyatakan." },
      { status: 415 }
    );
  }

  const sha256 = `0x${createHash("sha256").update(buffer).digest("hex")}`;

  const fileName = `${Date.now()}-${randomUUID().slice(0, 8)}-${safeName(file.name)}`;
  const relativePath = relativeStoragePath(orderId, fileName);
  const absolutePath = resolveEvidencePath(relativePath);
  if (!absolutePath) {
    return NextResponse.json(
      { error: "Path penyimpanan file tidak valid." },
      { status: 500 }
    );
  }

  try {
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, buffer);
  } catch (error) {
    return NextResponse.json(
      { error: `Gagal menyimpan file: ${errorMessage(error)}` },
      { status: 500 }
    );
  }

  try {
    const pool = getPool();
    const [result] = await pool.execute(
      `insert into order_evidence
         (order_id, stage, uploader_address, file_name, file_path, mime_type, size_bytes, sha256)
       values (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        stage,
        uploaderAddress.trim(),
        safeName(file.name),
        relativePath,
        file.type,
        buffer.length,
        sha256,
      ]
    );
    const insertId = (result as { insertId: number }).insertId;
    const [rows] = await pool.query("select * from order_evidence where id = ?", [insertId]);
    const row = (rows as OrderEvidenceRow[])[0];
    // file_path di respons = URL route penyajian (bukan path fisik).
    return NextResponse.json({ ...row, file_path: evidenceFileUrl(insertId) }, { status: 201 });
  } catch (error) {
    // file sudah tersimpan tapi metadata gagal → hapus supaya tidak jadi orphan
    await unlink(absolutePath).catch(() => undefined);
    return NextResponse.json(
      { error: `Gagal menyimpan metadata bukti: ${errorMessage(error)}` },
      { status: 500 }
    );
  }
}
